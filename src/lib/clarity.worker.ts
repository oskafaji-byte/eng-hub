import { improvePixels } from './clarity';
const checkpoint = 'kandinskylab/Kandinsky-ImageSR-2.0-GGUF';
const send = (data: object) => self.postMessage(data);
self.onmessage = async ({ data }: { data: { image: ImageData; scale: 1 | 2 | 4 } }) => {
  const { image, scale } = data;
  try {
    if (scale === 1) {
      const result = improvePixels(image.data, image.width, image.height);
      send({ pixels: result, width: image.width, height: image.height });
      return;
    }
    const { KandinskyImageSRModularPipeline: Pipeline } = await import('@huggingface/diffusers');
    if (!(await Pipeline.checkAvailability(checkpoint)).ok) {
      send({ error: 'unsupported' });
      return;
    }
    let last = 0;
    const model = await Pipeline.from_pretrained(checkpoint, {
      device_map: 'cpu',
      dtype: 'bfloat16',
      progress_callback(e) {
        if (e.phase === 'download' && Date.now() - last > 250) {
          last = Date.now();
          send({ loading: true, part: e.component, mb: Math.floor((e.loaded || 0) / 1048576) });
        }
      },
    });
    try {
      model.enable_model_cpu_offload();
      send({ processing: true });
      const [result] = await model({ image, upscale_factor: scale, creativity: 0 });
      const rgba = result.rgba();
      send({ pixels: rgba.data, width: rgba.width, height: rgba.height });
    } finally {
      await model.dispose();
    }
  } catch {
    send({ error: 'failed' });
  }
};
