FROM lscr.io/linuxserver/blender:latest
# Software Vulkan produced viewport artifacts on the tested Codespaces VM.
# Keep the upstream startup arguments and choose OpenGL for both display modes.
RUN sed -i 's/^blender /blender --gpu-backend opengl /' /defaults/autostart /defaults/autostart_wayland \
    && grep -q '^blender --gpu-backend opengl ' /defaults/autostart \
    && grep -q '^blender --gpu-backend opengl ' /defaults/autostart_wayland
