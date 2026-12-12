FROM ghcr.io/linuxserver/blender@sha256:aa4cfd05791b1aec1b24163efb1d6a41f35392ae7ac12ff8f4a44bc0f82b3ec9
USER root
ENV PYTHONDONTWRITEBYTECODE=1
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
COPY tools/upstream/blender/ /opt/creative/upstream/
COPY tools/site_mcp/ /opt/creative/
RUN python3 -m venv /opt/creative/venv \
    && /opt/creative/venv/bin/pip install --no-cache-dir --require-hashes -r /opt/creative/blender-requirements.txt \
    && /opt/creative/venv/bin/pip install --no-cache-dir --no-deps --no-build-isolation /opt/creative/upstream \
    && /opt/creative/venv/bin/pip freeze > /opt/creative/runtime-freeze.txt
RUN /opt/creative/venv/bin/pip install --no-cache-dir --require-hashes \
      --only-binary=:all: --platform any --implementation py --python-version 311 \
      --target /opt/creative/blender-python -r /opt/creative/requests-requirements.txt \
    && sed -i 's|^blender |blender --gpu-backend opengl --python /opt/creative/blender_startup.py |' \
       /defaults/autostart /defaults/autostart_wayland \
    && grep -q 'blender_startup.py' /defaults/autostart \
    && grep -q 'blender_startup.py' /defaults/autostart_wayland
ENV BLENDER_USER_CONFIG=/config/creative/blender/config \
    BLENDER_USER_SCRIPTS=/config/creative/blender/scripts \
    DISABLE_TELEMETRY=true BLENDERMCP_NO_UPDATE_CHECK=1
COPY .devcontainer/browser/site-mcp-service /etc/s6-overlay/s6-rc.d/svc-creative-mcp/run
COPY .devcontainer/browser/site-ipc-init /etc/s6-overlay/s6-rc.d/init-creative-ipc/run
RUN chmod 755 /etc/s6-overlay/s6-rc.d/svc-creative-mcp/run /etc/s6-overlay/s6-rc.d/init-creative-ipc/run \
    && printf 'longrun\n' > /etc/s6-overlay/s6-rc.d/svc-creative-mcp/type \
    && printf 'oneshot\n' > /etc/s6-overlay/s6-rc.d/init-creative-ipc/type \
    && printf '/etc/s6-overlay/s6-rc.d/init-creative-ipc/run\n' > /etc/s6-overlay/s6-rc.d/init-creative-ipc/up \
    && mkdir -p /etc/s6-overlay/s6-rc.d/svc-creative-mcp/dependencies.d \
                /etc/s6-overlay/s6-rc.d/init-creative-ipc/dependencies.d \
    && touch /etc/s6-overlay/s6-rc.d/init-creative-ipc/dependencies.d/init-services \
             /etc/s6-overlay/s6-rc.d/svc-creative-mcp/dependencies.d/init-creative-ipc \
    && if [ -d /etc/s6-overlay/user-bundles.d/user/contents.d ]; then \
         touch /etc/s6-overlay/user-bundles.d/user/contents.d/svc-creative-mcp; \
       else mkdir -p /etc/s6-overlay/s6-rc.d/user/contents.d \
         && touch /etc/s6-overlay/s6-rc.d/user/contents.d/svc-creative-mcp; fi

RUN mkdir -p /etc/s6-overlay/s6-rc.d/svc-selkies/dependencies.d \
    && touch /etc/s6-overlay/s6-rc.d/svc-selkies/dependencies.d/init-creative-ipc

COPY web-ui/ /opt/creative/web-ui/
RUN python3 /opt/creative/web-ui/install.py
ENV SELKIES_WEB_ROOT=/usr/share/selkies/web
