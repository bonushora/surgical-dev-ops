#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#include <windows.h>
#include <aclapi.h>
#include <sddl.h>
#include <fcntl.h>
#include <io.h>
#include <cstdio>
#include <vector>

#include <iostream>
#include <string>

namespace {

std::string utf8(const std::wstring& value) {
  if (value.empty()) return std::string();
  int size = WideCharToMultiByte(
    CP_UTF8, WC_ERR_INVALID_CHARS, value.data(), static_cast<int>(value.size()),
    nullptr, 0, nullptr, nullptr
  );
  if (size <= 0) return std::string();
  std::string result(static_cast<size_t>(size), '\0');
  if (WideCharToMultiByte(
        CP_UTF8, WC_ERR_INVALID_CHARS, value.data(), static_cast<int>(value.size()),
        result.data(), size, nullptr, nullptr) != size) {
    return std::string();
  }
  return result;
}

void printJsonString(const std::wstring& value) {
  const std::string encoded = utf8(value);
  std::cout << '"';
  static constexpr char hex[] = "0123456789abcdef";
  for (unsigned char ch : encoded) {
    switch (ch) {
      case '\\': std::cout << "\\\\"; break;
      case '"': std::cout << "\\\""; break;
      case '\n': std::cout << "\\n"; break;
      case '\r': std::cout << "\\r"; break;
      case '\t': std::cout << "\\t"; break;
      default:
        if (ch < 0x20) {
          std::cout << "\\u00" << hex[(ch >> 4) & 0x0f] << hex[ch & 0x0f];
        } else {
          std::cout << static_cast<char>(ch);
        }
    }
  }
  std::cout << '"';
}

int fail(const wchar_t* operation, DWORD errorCode) {
  std::cout << "{\"schema\":\"sdo.windows_native_durability_helper.v1\","
               "\"decision\":\"FAILED\",\"operation\":";
  printJsonString(operation);
  std::cout << ",\"win32Error\":" << errorCode << "}" << std::endl;
  return 2;
}

int flushDirectory(const std::wstring& directory) {
  HANDLE handle = CreateFileW(
    directory.c_str(),
    GENERIC_READ | GENERIC_WRITE,
    FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
    nullptr,
    OPEN_EXISTING,
    FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT,
    nullptr
  );

  if (handle == INVALID_HANDLE_VALUE) {
    return fail(L"FLUSH_DIRECTORY", GetLastError());
  }

  FILE_ATTRIBUTE_TAG_INFO tagInfo{};
  if (!GetFileInformationByHandleEx(
        handle, FileAttributeTagInfo, &tagInfo, sizeof(tagInfo))) {
    DWORD error = GetLastError();
    CloseHandle(handle);
    return fail(L"FLUSH_DIRECTORY", error);
  }

  if ((tagInfo.FileAttributes & FILE_ATTRIBUTE_DIRECTORY) == 0 ||
      (tagInfo.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
    CloseHandle(handle);
    return fail(L"FLUSH_DIRECTORY", ERROR_REPARSE_TAG_INVALID);
  }

  if (!FlushFileBuffers(handle)) {
    DWORD error = GetLastError();
    CloseHandle(handle);
    return fail(L"FLUSH_DIRECTORY", error);
  }

  BY_HANDLE_FILE_INFORMATION info{};
  if (!GetFileInformationByHandle(handle, &info)) {
    DWORD error = GetLastError();
    CloseHandle(handle);
    return fail(L"FLUSH_DIRECTORY", error);
  }

  CloseHandle(handle);

  const unsigned long long fileIndex =
    (static_cast<unsigned long long>(info.nFileIndexHigh) << 32) |
    static_cast<unsigned long long>(info.nFileIndexLow);

  std::cout << "{\"schema\":\"sdo.windows_native_durability_helper.v1\","
               "\"decision\":\"CONFIRMED\","
               "\"operation\":\"FLUSH_DIRECTORY\","
               "\"primitive\":\"CreateFileW+FlushFileBuffers\","
               "\"volumeSerialNumber\":" << info.dwVolumeSerialNumber << ","
               "\"fileIndex\":\"" << fileIndex << "\","
               "\"subject\":";
  printJsonString(directory);
  std::cout << "}" << std::endl;
  return 0;
}


constexpr DWORD MAX_PRIVATE_KEY_BYTES = 64 * 1024;

struct LocalAllocation {
  HLOCAL value = nullptr;
  ~LocalAllocation() { if (value) LocalFree(value); }
};

struct ScopedHandle {
  HANDLE value = INVALID_HANDLE_VALUE;
  ~ScopedHandle() { if (value != INVALID_HANDLE_VALUE && value != nullptr) CloseHandle(value); }
};

bool currentUserSid(std::vector<BYTE>& buffer, PSID& sid) {
  ScopedHandle token;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token.value)) return false;
  DWORD size = 0;
  GetTokenInformation(token.value, TokenUser, nullptr, 0, &size);
  if (size == 0 || size > MAX_PRIVATE_KEY_BYTES) return false;
  buffer.resize(size);
  if (!GetTokenInformation(token.value, TokenUser, buffer.data(), size, &size)) return false;
  sid = reinterpret_cast<TOKEN_USER*>(buffer.data())->User.Sid;
  return IsValidSid(sid) != FALSE;
}

bool privateKeyName(const std::wstring& subject) {
  const auto separator = subject.find_last_of(L"\\/");
  return separator != std::wstring::npos &&
    subject.substr(separator + 1) == L"private-key.pkcs8.pem";
}

// Compare the physical DOS path reported by the opened handle, not merely
// the caller's lexical name. The bridge supplies a canonical local path.
bool exactLocalPath(HANDLE handle, const std::wstring& expected) {
  if (expected.size() < 3 || expected[1] != L':' || expected[2] != L'\\' ||
      expected.find(L':', 2) != std::wstring::npos ||
      expected.find(L'/') != std::wstring::npos) return false;
  const DWORD flags = FILE_NAME_NORMALIZED | VOLUME_NAME_DOS;
  const DWORD needed = GetFinalPathNameByHandleW(handle, nullptr, 0, flags);
  if (needed == 0 || needed > 32768) return false;
  std::vector<wchar_t> buffer(static_cast<size_t>(needed) + 1);
  const DWORD length = GetFinalPathNameByHandleW(handle, buffer.data(),
    static_cast<DWORD>(buffer.size()), flags);
  if (length == 0 || length >= buffer.size()) return false;
  std::wstring physical(buffer.data(), length);
  const std::wstring prefix = L"\\\\?\\";
  if (physical.compare(0, prefix.size(), prefix) != 0) return false;
  physical.erase(0, prefix.size());
  if (physical.size() != expected.size()) return false;
  // Only the drive letter is case insensitive; preserve exact component names.
  return CompareStringOrdinal(physical.data(), 1, expected.data(), 1, TRUE) == CSTR_EQUAL &&
    physical.compare(1, std::wstring::npos, expected, 1, std::wstring::npos) == 0;
}

bool openPrivateKeyParent(const std::wstring& subject, ScopedHandle& parent) {
  const auto separator = subject.find_last_of(L'\\');
  if (separator == std::wstring::npos || separator <= 2) return false;
  const std::wstring directory = subject.substr(0, separator);
  parent.value = CreateFileW(directory.c_str(), FILE_READ_ATTRIBUTES,
    FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING,
    FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
  if (parent.value == INVALID_HANDLE_VALUE) return false;
  FILE_ATTRIBUTE_TAG_INFO info{};
  return GetFileInformationByHandleEx(parent.value, FileAttributeTagInfo, &info, sizeof(info)) &&
    (info.FileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0 &&
    (info.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) == 0 &&
    exactLocalPath(parent.value, directory);
}

bool verifyPrivateKeyHandle(HANDLE handle, PSID user) {
  BY_HANDLE_FILE_INFORMATION info{};
  if (!GetFileInformationByHandle(handle, &info) ||
      (info.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT)) != 0 ||
      info.nNumberOfLinks != 1) return false;
  PSID owner = nullptr;
  PACL acl = nullptr;
  PSECURITY_DESCRIPTOR descriptor = nullptr;
  const DWORD status = GetSecurityInfo(handle, SE_FILE_OBJECT,
    OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
    &owner, nullptr, &acl, nullptr, &descriptor);
  LocalAllocation allocation{descriptor};
  if (status != ERROR_SUCCESS || !descriptor || !owner || !acl ||
      !IsValidSid(owner) || !EqualSid(owner, user) || !IsValidAcl(acl) ||
      acl->AceCount != 1) return false;
  SECURITY_DESCRIPTOR_CONTROL control{};
  DWORD revision = 0;
  if (!GetSecurityDescriptorControl(descriptor, &control, &revision) ||
      (control & SE_DACL_PROTECTED) == 0) return false;
  void* raw = nullptr;
  if (!GetAce(acl, 0, &raw) || !raw) return false;
  const auto* ace = static_cast<const ACCESS_ALLOWED_ACE*>(raw);
  if (ace->Header.AceType != ACCESS_ALLOWED_ACE_TYPE ||
      ace->Header.AceFlags != 0 || ace->Mask != FILE_ALL_ACCESS) return false;
  PSID principal = const_cast<DWORD*>(&ace->SidStart);
  return IsValidSid(principal) && EqualSid(principal, user);
}

int createPrivateKey(const std::wstring& subject) {
  if (!privateKeyName(subject)) return fail(L"CREATE_PRIVATE_KEY", ERROR_INVALID_PARAMETER);
  ScopedHandle parent;
  if (!openPrivateKeyParent(subject, parent)) return fail(L"CREATE_PRIVATE_KEY_PARENT", ERROR_ACCESS_DENIED);
  std::vector<BYTE> userBuffer;
  PSID user = nullptr;
  if (!currentUserSid(userBuffer, user)) return fail(L"CREATE_PRIVATE_KEY", ERROR_ACCESS_DENIED);
  LPWSTR sidText = nullptr;
  if (!ConvertSidToStringSidW(user, &sidText)) return fail(L"CREATE_PRIVATE_KEY", GetLastError());
  LocalAllocation sidAllocation{sidText};
  const std::wstring sddl = std::wstring(L"O:") + sidText + L"D:P(A;;FA;;;" + sidText + L")";
  PSECURITY_DESCRIPTOR descriptor = nullptr;
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(
      sddl.c_str(), SDDL_REVISION_1, &descriptor, nullptr)) {
    return fail(L"CREATE_PRIVATE_KEY", GetLastError());
  }
  LocalAllocation descriptorAllocation{descriptor};
  SECURITY_ATTRIBUTES attributes{sizeof(SECURITY_ATTRIBUTES), descriptor, FALSE};
  // Read a bounded private-key payload via stdin, never via argv or logs.
  if (_setmode(_fileno(stdin), _O_BINARY) == -1) return fail(L"CREATE_PRIVATE_KEY", ERROR_INVALID_DATA);
  std::vector<char> bytes(MAX_PRIVATE_KEY_BYTES + 1);
  std::cin.read(bytes.data(), static_cast<std::streamsize>(bytes.size()));
  const auto count = std::cin.gcount();
  if (count <= 0 || count > MAX_PRIVATE_KEY_BYTES || std::cin.bad()) {
    SecureZeroMemory(bytes.data(), bytes.size());
    return fail(L"CREATE_PRIVATE_KEY", ERROR_INVALID_DATA);
  }
  ScopedHandle handle{CreateFileW(subject.c_str(), GENERIC_READ | GENERIC_WRITE | READ_CONTROL,
    0, &attributes, CREATE_NEW, FILE_ATTRIBUTE_NORMAL | FILE_FLAG_OPEN_REPARSE_POINT, nullptr)};
  const wchar_t* failedStage = handle.value == INVALID_HANDLE_VALUE ? L"CREATE_PRIVATE_KEY_OPEN" :
    !exactLocalPath(handle.value, subject) ? L"CREATE_PRIVATE_KEY_PATH" :
    !verifyPrivateKeyHandle(handle.value, user) ? L"CREATE_PRIVATE_KEY_ACL" : nullptr;
  if (failedStage) {
    SecureZeroMemory(bytes.data(), bytes.size());
    return fail(failedStage, ERROR_ACCESS_DENIED);
  }
  DWORD written = 0;
  const BOOL wrote = WriteFile(handle.value, bytes.data(), static_cast<DWORD>(count), &written, nullptr);
  SecureZeroMemory(bytes.data(), bytes.size());
  if (!wrote || written != static_cast<DWORD>(count) || !FlushFileBuffers(handle.value)) {
    return fail(L"CREATE_PRIVATE_KEY", ERROR_WRITE_FAULT);
  }
  std::cout << "{\"schema\":\"sdo.windows_private_key.v1\",\"decision\":\"CONFIRMED\",\"operation\":\"CREATE_PRIVATE_KEY\",\"subject\":";
  printJsonString(subject);
  std::cout << "}" << std::endl;
  return 0;
}

int readPrivateKey(const std::wstring& subject) {
  if (!privateKeyName(subject)) return fail(L"READ_PRIVATE_KEY", ERROR_INVALID_PARAMETER);
  ScopedHandle parent;
  if (!openPrivateKeyParent(subject, parent)) return fail(L"READ_PRIVATE_KEY_PARENT", ERROR_ACCESS_DENIED);
  std::vector<BYTE> userBuffer;
  PSID user = nullptr;
  if (!currentUserSid(userBuffer, user)) return fail(L"READ_PRIVATE_KEY", ERROR_ACCESS_DENIED);
  ScopedHandle handle{CreateFileW(subject.c_str(), GENERIC_READ | READ_CONTROL,
    FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT, nullptr)};
  const wchar_t* failedStage = handle.value == INVALID_HANDLE_VALUE ? L"READ_PRIVATE_KEY_OPEN" :
    !exactLocalPath(handle.value, subject) ? L"READ_PRIVATE_KEY_PATH" :
    !verifyPrivateKeyHandle(handle.value, user) ? L"READ_PRIVATE_KEY_ACL" : nullptr;
  if (failedStage) return fail(failedStage, ERROR_ACCESS_DENIED);
  LARGE_INTEGER size{};
  if (!GetFileSizeEx(handle.value, &size) || size.QuadPart <= 0 ||
      size.QuadPart > MAX_PRIVATE_KEY_BYTES) return fail(L"READ_PRIVATE_KEY", ERROR_INVALID_DATA);
  std::vector<char> bytes(static_cast<size_t>(size.QuadPart));
  DWORD count = 0;
  if (!ReadFile(handle.value, bytes.data(), static_cast<DWORD>(bytes.size()), &count, nullptr) ||
      count != bytes.size() || _setmode(_fileno(stdout), _O_BINARY) == -1) {
    SecureZeroMemory(bytes.data(), bytes.size());
    return fail(L"READ_PRIVATE_KEY", ERROR_READ_FAULT);
  }
  // The caller consumes this private pipe directly; no key bytes are logged.
  std::cout.write(bytes.data(), static_cast<std::streamsize>(count));
  std::cout.flush();
  SecureZeroMemory(bytes.data(), bytes.size());
  return std::cout.good() ? 0 : 2;
}

}  // namespace

int wmain(int argc, wchar_t* argv[]) {
  if (argc != 3) return fail(L"INVALID_ARGUMENTS", ERROR_INVALID_PARAMETER);

  const std::wstring operation(argv[1]);
  const std::wstring subject(argv[2]);

  if (operation == L"flush-directory") {
    return flushDirectory(subject);
  }

  if (operation == L"create-private-key") return createPrivateKey(subject);
  if (operation == L"read-private-key") return readPrivateKey(subject);

  return fail(L"UNSUPPORTED_OPERATION", ERROR_NOT_SUPPORTED);
}
