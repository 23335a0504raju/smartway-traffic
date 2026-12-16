import { useState } from 'react';

/** The video's first picture with the counting line on it. Two clicks draw a new line. */
const LinePicker = ({ frame, line, onChange }) => {
    const [start, setStart] = useState(null);

    const click = (e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const clamp = (n) => Math.min(1, Math.max(0, Math.round(n * 1000) / 1000));
        const point = [clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height)];
        if (!start) return setStart(point);
        setStart(null);
        // too short to be a line: a double click
        if ((point[0] - start[0]) ** 2 + (point[1] - start[1]) ** 2 >= 0.01) onChange([...start, ...point]);
    };

    const [x1, y1, x2, y2] = line;
    return (
        <div>
            <div className="relative cursor-crosshair overflow-hidden rounded-lg bg-black" onClick={click}>
                <img src={`data:image/jpeg;base64,${frame.image}`} alt="First frame of the video" className="block w-full" draggable="false" />
                <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                    {!start && <line x1={x1 * 1000} y1={y1 * 1000} x2={x2 * 1000} y2={y2 * 1000} stroke="#ffc21a" strokeWidth="4" vectorEffect="non-scaling-stroke" />}
                </svg>
                {start && <span className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-black bg-[#ffc21a]" style={{ left: `${start[0] * 100}%`, top: `${start[1] * 100}%` }} />}
            </div>
            <p className="mt-1.5 text-xs text-muted">
                {start ? 'Now click where the line should end.' : 'Click twice to draw the line across the lanes you want counted.'}
            </p>
        </div>
    );
};

export default LinePicker;
