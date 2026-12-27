declare module "lucide-react" {
  import type { ForwardRefExoticComponent, RefAttributes, SVGProps } from "react";

  export interface LucideProps extends SVGProps<SVGSVGElement> {
    size?: string | number;
    strokeWidth?: string | number;
    absoluteStrokeWidth?: boolean;
  }

  export type LucideIcon = ForwardRefExoticComponent<
    Omit<LucideProps, "ref"> & RefAttributes<SVGSVGElement>
  >;

  export const Play: LucideIcon;
  export const Pause: LucideIcon;
  export const RotateCcw: LucideIcon;
  export const FolderOpen: LucideIcon;
  export const Plus: LucideIcon;
  export const Upload: LucideIcon;
  export const Music: LucideIcon;
  export const FileText: LucideIcon;
  export const Image: LucideIcon;
  export const Save: LucideIcon;
  export const Volume2: LucideIcon;
  export const VolumeX: LucideIcon;
  export const Sliders: LucideIcon;
  export const Keyboard: LucideIcon;
  export const AudioWaveform: LucideIcon;
  export const Sparkles: LucideIcon;
  export const Film: LucideIcon;
  export const Download: LucideIcon;
  export const CheckCircle2: LucideIcon;
  export const AlertCircle: LucideIcon;
  export const Loader2: LucideIcon;
  export const SkipBack: LucideIcon;
  export const SkipForward: LucideIcon;
  export const ZoomIn: LucideIcon;
  export const ZoomOut: LucideIcon;
  export const Undo2: LucideIcon;
  export const RefreshCw: LucideIcon;
  export const Scissors: LucideIcon;
  export const Palette: LucideIcon;
  export const Users: LucideIcon;
  export const Activity: LucideIcon;
  export const Cpu: LucideIcon;
  export const Trash2: LucideIcon;
  export const X: LucideIcon;
}
