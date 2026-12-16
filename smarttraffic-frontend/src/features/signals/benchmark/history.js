// Past benchmark runs, kept in this browser only and separately for each account.
const KEEP = 10;
const key = (account) => `benchmark-history:${account}`;

export function loadHistory(storage, account) {
    try {
        const saved = JSON.parse(storage.getItem(key(account)));
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

export function addToHistory(storage, account, run) {
    const history = [run, ...loadHistory(storage, account)].slice(0, KEEP);
    try {
        storage.setItem(key(account), JSON.stringify(history));
    } catch {
        // storage full or switched off: the run is still shown until the page is closed
    }
    return history;
}
