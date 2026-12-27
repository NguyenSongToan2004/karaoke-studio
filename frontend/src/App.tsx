import { useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";
import { useProjectStore } from "./store/useProjectStore";
import { PreviewCanvas } from "./components/PreviewCanvas";

export default function App() {
  const { project } = useProjectStore();
  const [playing, setPlaying] = useState(false);
  const startTimeRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);

  const getCurrentTime = () => {
    if (!playing) return elapsedRef.current;
    return elapsedRef.current + (performance.now() - startTimeRef.current) / 1000;
  };

  const togglePlay = () => {
    if (playing) {
      elapsedRef.current = getCurrentTime();
      setPlaying(false);
    } else {
      startTimeRef.current = performance.now();
      setPlaying(true);
    }
  };

  const resetDemo = () => {
    elapsedRef.current = 0;
    startTimeRef.current = performance.now();
    setPlaying(false);
  };

  return (
    <div className="min-h-screen p-6 max-w-5xl mx-auto space-y-6">
      <header className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-cyan-400">Karaoke Studio</h1>
          <p className="text-sm text-slate-400">{project.title}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={togglePlay}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold"
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
            {playing ? "Tạm dừng" : "Chạy thử Preview"}
          </button>
          <button
            onClick={resetDemo}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            title="Reset"
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </header>

      <PreviewCanvas project={project} getCurrentTime={getCurrentTime} />
    </div>
  );
}
