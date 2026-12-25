import { createContext } from "react";
import type { Slide } from "../../engine/schema";

export const StageScaleContext = createContext<number>(1);

export interface SlideEditContextValue {
  patchSlide: (patch: Partial<Slide>) => void;
  selectedElementId?: string;
  onSelectElement?: (id?: string) => void;
}

export const SlideEditContext = createContext<SlideEditContextValue | undefined>(undefined);
