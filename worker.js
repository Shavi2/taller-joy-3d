/* worker.js — hace los cálculos pesados sin bloquear la pantalla */
importScripts('kernel.js');
onmessage = async e => {
  const { id, q } = e.data;
  try { postMessage({ id, r: await K.job(q) }); }
  catch (x) { postMessage({ id, e: String(x && x.message || x) }); }
};
