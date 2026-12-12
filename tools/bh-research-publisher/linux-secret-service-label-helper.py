#!/usr/bin/python3
"""R6B-P1: Secret Service collection+label metadata probe. No secret retrieval.

The only permitted D-Bus calls are GetNameOwner and Properties.Get for
Service.Collections, Collection.Label/Items and Item.Label/Locked.
Never print raw paths, labels, attributes, errors, or credentials.
"""
import json
import re
import sys
import time

SERVICE = 'org.freedesktop.secrets'
OBJECT = '/org/freedesktop/secrets'
COLLECTION = 'BH-RPP'
ITEM = 'BH-RPP-SANDBOX-v1.1'
COLLECTION_IFACE = 'org.freedesktop.Secret.Collection'
ITEM_IFACE = 'org.freedesktop.Secret.Item'
COLLECTION_PATH = re.compile(r'^/org/freedesktop/secrets/collection/[A-Za-z0-9_]+$')
ITEM_PATH = re.compile(r'^/org/freedesktop/secrets/collection/[A-Za-z0-9_]+/[A-Za-z0-9_]+$')
SCHEMA = 'bh.rpp.r6b.p1.fixed-label-helper-result.v1'


def result(reason, collection_count=None, item_count=None, locked=None):
    """Project only allowlisted status, bounded counts and lock state."""
    return {
        'schema': SCHEMA,
        'reason': reason,
        'collectionMatchCount': collection_count,
        'itemMatchCount': item_count,
        'itemLocked': locked
    }


def _paths(value, pattern, limit):
    if not isinstance(value, (list, tuple)) or len(value) > limit:
        raise ValueError('invalid-path-sequence')
    if any(not isinstance(p, str) or not pattern.fullmatch(p) for p in value):
        raise ValueError('invalid-path')
    if len(set(value)) != len(value):
        raise ValueError('duplicate-path')
    return value


def _label(value):
    if not isinstance(value, str) or len(value) > 256:
        raise ValueError('invalid-label')
    return value


def locate(get_property, collection_paths):
    """Pure selection logic; get_property is injected for offline tests only.

    The production entrypoint always supplies the fixed Gio Properties.Get
    implementation, and no CLI option accepts injected properties or selectors.
    """
    try:
        collections = _paths(collection_paths, COLLECTION_PATH, 64)
        matched_collections = [p for p in collections
                               if _label(get_property(p, COLLECTION_IFACE, 'Label')) == COLLECTION]
        if len(matched_collections) != 1:
            return result('BLOCKED_COLLECTION_NOT_FOUND' if not matched_collections
                          else 'BLOCKED_AMBIGUOUS_COLLECTION', len(matched_collections))
        collection = matched_collections[0]
        items = _paths(get_property(collection, COLLECTION_IFACE, 'Items'), ITEM_PATH, 256)
        if any(not p.startswith(collection + '/') for p in items):
            raise ValueError('item-outside-collection')
        matched_items = [p for p in items if _label(get_property(p, ITEM_IFACE, 'Label')) == ITEM]
        if len(matched_items) != 1:
            return result('BLOCKED_ITEM_NOT_FOUND' if not matched_items
                          else 'BLOCKED_AMBIGUOUS_ITEM', 1, len(matched_items))
        locked = get_property(matched_items[0], ITEM_IFACE, 'Locked')
        if type(locked) is not bool:
            raise ValueError('invalid-locked')
        return result('BLOCKED_MATCHED_ITEM_LOCKED' if locked
                      else 'BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH', 1, 1, locked)
    except Exception:
        return result('BLOCKED_INVALID_METADATA')


def query_local():
    # Imports are lazy, to permit fully offline unit tests without a D-Bus
    # session, Secret Service provider or Python gi installation.
    import gi
    gi.require_version('Gio', '2.0')
    from gi.repository import Gio, GLib

    deadline = time.monotonic() + 5.0
    conn = Gio.bus_get_sync(Gio.BusType.SESSION, None)
    flags = Gio.DBusCallFlags.NO_AUTO_START

    def call(dest, object_path, interface, method, signature, data, expected):
        remaining_ms = int((deadline - time.monotonic()) * 1000)
        if remaining_ms < 1:
            raise TimeoutError('metadata-deadline')
        reply = conn.call_sync(
            dest, object_path, interface, method,
            GLib.Variant(signature, data), GLib.VariantType.new(expected),
            flags, min(remaining_ms, 2500), None
        )
        return reply

    name_reply = call('org.freedesktop.DBus', '/org/freedesktop/DBus',
                      'org.freedesktop.DBus', 'GetNameOwner', '(s)', (SERVICE,), '(s)')
    owner = name_reply.unpack()[0]
    if not isinstance(owner, str) or not re.fullmatch(r':[0-9]+(?:\.[0-9]+)+', owner):
        raise ValueError('invalid-owner')

    def get_property(path, interface, property_name):
        response = call(owner, path, 'org.freedesktop.DBus.Properties',
                        'Get', '(ss)', (interface, property_name), '(v)')
        return response.get_child_value(0).get_variant().unpack()

    collections = get_property(OBJECT, 'org.freedesktop.Secret.Service', 'Collections')
    return locate(get_property, collections)


def main():
    if len(sys.argv) != 2 or sys.argv[1] != '--query-fixed-metadata':
        sys.stderr.write('BLOCKED: FIXED_METADATA_QUERY_ONLY\n')
        return 2
    try:
        answer = query_local()
    except Exception:
        answer = result('BLOCKED_METADATA_QUERY_FAILED')
    sys.stdout.write(json.dumps(answer, sort_keys=True, separators=(',', ':')) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
