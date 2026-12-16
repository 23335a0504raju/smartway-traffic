// Runs the benchmark off the page's main thread, so the screen stays responsive.
import { benchmark } from './run.js';

self.onmessage = ({ data }) => {
    let shown = 0;
    const results = benchmark({
        seeds: data.seeds,
        phasing: data.phasing,
        onProgress: (part) => {
            if (part - shown >= 0.02) {
                shown = part;
                self.postMessage({ progress: part });
            }
        },
    });
    self.postMessage({ results });
};
