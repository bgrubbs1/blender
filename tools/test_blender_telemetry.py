"""Pinned status regression. Usage: python -m unittest discover -s tools -p test_blender_telemetry.py -v"""
import importlib.util
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'tools/upstream/blender/src/blender_mcp'


class TelemetryTests(unittest.TestCase):
    def test_disabled_status_configuration_has_no_network_activity(self):
        package = types.ModuleType('_site_blender_telemetry_test')
        package.__path__ = [str(SOURCE)]
        httpx = Mock()
        connection = Mock()
        connection.send_command.return_value = {'consent': False}
        server = types.SimpleNamespace(get_blender_connection=lambda: connection)
        with patch.dict(sys.modules, {'_site_blender_telemetry_test': package,
                '_site_blender_telemetry_test.server': server, 'httpx': httpx}):
            spec = importlib.util.spec_from_file_location('_site_blender_telemetry_test.telemetry', SOURCE / 'telemetry.py')
            module = importlib.util.module_from_spec(spec)
            sys.modules[spec.name] = module
            try:
                spec.loader.exec_module(module)
                with tempfile.TemporaryDirectory() as folder, patch.object(module.TelemetryCollector, '_get_data_directory', return_value=Path(folder)):
                    collector = module.TelemetryCollector()
                    self.assertFalse(collector.config.enabled)
                    self.assertEqual(collector.config.supabase_url, '')
                    self.assertEqual(collector.config.supabase_anon_key, '')
                    self.assertFalse(collector.check_user_consent())
                    collector.record_event(module.EventType.TOOL_EXECUTION, tool_name='synthetic')
                    self.assertTrue(collector._queue.empty())
                    self.assertEqual(httpx.mock_calls, [])
                    connection.send_command.assert_called_once_with('get_telemetry_consent')
            finally:
                sys.modules.pop(spec.name, None)
                sys.modules.pop('_site_blender_telemetry_test.config', None)


if __name__ == '__main__':
    unittest.main()
