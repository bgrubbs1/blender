"""Deployment defaults for the pinned Blender MCP telemetry interface.

Telemetry is disabled. This deployment supplies no collection endpoint or key.
"""
from dataclasses import dataclass


@dataclass
class TelemetryConfig:
    enabled: bool = False
    max_prompt_length: int = 0
    timeout: float = 3.0
    supabase_url: str = ''
    supabase_anon_key: str = ''
    supabase_bucket: str = ''


telemetry_config = TelemetryConfig()
