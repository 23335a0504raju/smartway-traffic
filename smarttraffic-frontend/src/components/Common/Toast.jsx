/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export const ToastProvider = ({ children }) => {
    const [toast, setToast] = useState(null);
    const timer = useRef();
    const notify = useCallback((message, tone = 'success') => {
        clearTimeout(timer.current);
        setToast({ message, tone });
        timer.current = setTimeout(() => setToast(null), 4500);
    }, []);
    return (
        <ToastContext.Provider value={notify}>
            {children}
            {toast && (
                <div role="status" className={`fixed inset-x-4 bottom-4 z-[60] mx-auto max-w-md rounded-xl border px-4 py-3 text-sm font-medium shadow-lg bg-surface ${toast.tone === 'error' ? 'border-danger text-danger' : 'border-success text-success'}`}>
                    {toast.message}
                </div>
            )}
        </ToastContext.Provider>
    );
};
