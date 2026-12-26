import type { FitViewOptions } from "@xyflow/react";

/** A small graph stays small in a large window. */
const MAX_FIT_ZOOM = 1.25;

export const FIT_OPTIONS: FitViewOptions = { maxZoom: MAX_FIT_ZOOM, padding: "24px" };
