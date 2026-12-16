const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// busy or temporarily down: worth another try
const temporary = (err) => !err.status || [429, 500, 502, 503, 504].includes(err.status);

/** Runs a Gemini call, trying again while the service is busy. */
export async function withRetry(call, delays = [2000, 8000]) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await call();
        } catch (err) {
            console.error(`Gemini attempt ${attempt + 1} failed:`, err.message);
            if (attempt >= delays.length || !temporary(err)) throw err;
            await wait(delays[attempt]);
        }
    }
}
