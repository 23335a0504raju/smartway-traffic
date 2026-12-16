// Videos: upload, analysis through the AI engine, and saved results.
import express from 'express';
import { makeAnalysis } from './analyze.js';
import { resultsRouter } from './results.js';
import { libraryRouter } from './router.js';

export { uploadErrorHandler } from './upload.js';

export function videosRouter(deps) {
    const analysis = makeAnalysis(deps);
    const router = express.Router();
    router.use(libraryRouter({ ...deps, ...analysis }));
    router.use(resultsRouter({ ...deps, ...analysis }));
    return router;
}
