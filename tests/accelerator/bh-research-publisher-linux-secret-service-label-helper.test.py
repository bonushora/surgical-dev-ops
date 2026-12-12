"""Pure offline tests; no GI import, D-Bus, Keyring or network access."""
import importlib.util
from pathlib import Path
import unittest

P = Path(__file__).resolve().parents[2] / 'tools/bh-research-publisher/linux-secret-service-label-helper.py'
spec = importlib.util.spec_from_file_location('fixed_keyring_label_probe', P)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
C1 = '/org/freedesktop/secrets/collection/login'
C2 = '/org/freedesktop/secrets/collection/session'
I1 = C1 + '/1'
I2 = C1 + '/2'


def mock(collections=(C1,), items=(I1,), collection_label='BH-RPP',
         item_labels=None, locked=False):
    labels = item_labels if item_labels is not None else {I1:'BH-RPP-SANDBOX-v1.1'}
    def prop(path, interface, name):
        if interface == mod.COLLECTION_IFACE and name == 'Label':
            return collection_label if path == C1 else 'other'
        if path == C1 and interface == mod.COLLECTION_IFACE and name == 'Items':
            return items
        if interface == mod.ITEM_IFACE and name == 'Label':
            return labels[path]
        if path == I1 and interface == mod.ITEM_IFACE and name == 'Locked':
            return locked
        if path == I2 and interface == mod.ITEM_IFACE and name == 'Locked':
            return locked
        raise ValueError('unexpected-property-call')
    return mod.locate(prop, collections)


class MetadataSelection(unittest.TestCase):
    def test_unique_unlocked_match_is_still_blocked(self):
        r = mock()
        self.assertEqual(r['reason'], 'BLOCKED_UNVERIFIED_UNIQUE_LABEL_MATCH')
        self.assertEqual((r['collectionMatchCount'],r['itemMatchCount'],r['itemLocked']), (1,1,False))
    def test_locked_match_stays_locked(self):
        self.assertEqual(mock(locked=True)['reason'],'BLOCKED_MATCHED_ITEM_LOCKED')
    def test_zero_collections_blocked(self):
        self.assertEqual(mock(collections=())['reason'],'BLOCKED_COLLECTION_NOT_FOUND')
    def test_different_collection_label_blocked(self):
        self.assertEqual(mock(collection_label='other')['reason'],'BLOCKED_COLLECTION_NOT_FOUND')
    def test_zero_items_blocked(self):
        self.assertEqual(mock(items=())['reason'],'BLOCKED_ITEM_NOT_FOUND')
    def test_other_item_label_blocked(self):
        self.assertEqual(mock(item_labels={I1:'unrelated'})['reason'],'BLOCKED_ITEM_NOT_FOUND')
    def test_duplicate_same_label_is_ambiguous(self):
        r=mock(items=(I1,I2),item_labels={I1:'BH-RPP-SANDBOX-v1.1',I2:'BH-RPP-SANDBOX-v1.1'})
        self.assertEqual(r['reason'],'BLOCKED_AMBIGUOUS_ITEM')
    def test_duplicate_collection_paths_fail_closed(self):
        self.assertEqual(mock(collections=(C1,C1))['reason'],'BLOCKED_INVALID_METADATA')
    def test_duplicate_item_paths_fail_closed(self):
        self.assertEqual(mock(items=(I1,I1))['reason'],'BLOCKED_INVALID_METADATA')
    def test_cross_collection_item_rejected(self):
        self.assertEqual(mock(items=(C2+'/1',))['reason'],'BLOCKED_INVALID_METADATA')
    def test_invalid_collection_path_rejected(self):
        self.assertEqual(mock(collections=('/tmp/secret',))['reason'],'BLOCKED_INVALID_METADATA')
    def test_invalid_item_path_rejected(self):
        self.assertEqual(mock(items=('/tmp/secret',))['reason'],'BLOCKED_INVALID_METADATA')
    def test_oversized_collections_rejected(self):
        self.assertEqual(mock(collections=tuple(C1+str(i) for i in range(65)))['reason'],'BLOCKED_INVALID_METADATA')
    def test_oversized_items_rejected(self):
        self.assertEqual(mock(items=tuple(C1+'/'+str(i) for i in range(257)))['reason'],'BLOCKED_INVALID_METADATA')
    def test_nonboolean_lock_status_rejected(self):
        self.assertEqual(mock(locked='false')['reason'],'BLOCKED_INVALID_METADATA')
    def test_getter_exceptions_never_echo_raw_data(self):
        def bad(*_): raise RuntimeError('PRIVATE-SECRET-IN-EXCEPTION')
        r=mod.locate(bad,(C1,))
        self.assertEqual(r['reason'],'BLOCKED_INVALID_METADATA')
        self.assertNotIn('PRIVATE-SECRET',str(r))
    def test_oversized_label_rejected(self):
        self.assertEqual(mock(collection_label='X'*257)['reason'],'BLOCKED_INVALID_METADATA')
    def test_type_invalid_metadata_rejected(self):
        self.assertEqual(mod.locate(lambda *_:None,'not-a-list')['reason'],'BLOCKED_INVALID_METADATA')
    def test_schema_does_not_expose_paths_or_labels(self):
        r=mock()
        self.assertEqual(set(r.keys()),{'schema','reason','collectionMatchCount','itemMatchCount','itemLocked'})
        self.assertNotIn('BH-RPP-SANDBOX',str(r))
        self.assertNotIn('/org/freedesktop/secrets',str(r))

if __name__ == '__main__': unittest.main()
