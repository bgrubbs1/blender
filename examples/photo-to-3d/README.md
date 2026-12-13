# Public photograph to 3D experiment

This sample used existing tencent/Hunyuan3D-2mini turbo weights on an owned GPU. No training or fine-tuning was performed. The resulting GLB was saved and reopened with matching vertex/face counts. Browser Copilot acceptance is recorded only after a completed test.

- [Original public photograph](https://www.pexels.com/photo/yellow-duck-toy-590750/) by NEOSiAM 18+ ([Pexels license](https://www.pexels.com/license/)).
- [Model source](https://github.com/Tencent-Hunyuan/Hunyuan3D-2), source commit `f8db63096c8282cb27354314d896feba5ba6ff8a`.
- [Cached model](https://huggingface.co/tencent/Hunyuan3D-2mini), snapshot `f90a0f7df7d5e6f71109cf333f6a95a0ae3194a6`.

![Public photo and generated front/reverse views](public-duck-cropped-comparison.png)

The untextured mesh has 129,232 vertices and 259,168 faces. It is a visual approximation; hidden geometry is inferred. The pull cord produced unwanted thin geometry. No dimensions or engineering accuracy were verified. Background masking was tailored to this white-background sample and is not a general photo segmenter.

`add-photo-duck-preview.py` adds a reduced 245-vertex preview with the official browser Blender Python tool. It preserves existing objects and places the preview at X=3. This reduced control test is separate from the full-resolution GLB. Current browser file-upload support accepts `.blend`; importing the GLB directly in the browser is not verified.

The GPU reconstruction step currently runs outside the webpage. GIMP and Inkscape remain 2D editors; this model does not turn them into 3D reconstruction engines.
