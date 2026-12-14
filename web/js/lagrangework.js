import { solveExperiment } from './lagrange.js';

globalThis.onmessage = ({ data }) => {
  const { id } = data;
  try { postMessage({ id, type: 'done', result: solveExperiment(data) }); }
  catch (err) { postMessage({ id, type: 'error', error: String(err.message || err) }); }
};
