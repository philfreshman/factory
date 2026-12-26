import type { Edge, EdgeProps } from "@xyflow/react";
import { ArrowLine, type Emphasis } from "../canvas/arrow-line";
import { curvedPath, endsOf, type Point } from "../canvas/geometry";

export type DependencyEdge = Edge<{ points: Point[]; emphasis: Emphasis }, "dependency">;

const POINTS_RIGHT = 0;
const POINTS_LEFT = 180;

export function DependencyEdgeView({ data }: EdgeProps<DependencyEdge>) {
    const ends = data && endsOf(data.points);
    if (!ends) return null;
    const { start, beforeTip, tip } = ends;
    return (
        <ArrowLine
            path={curvedPath(data.points)}
            start={start}
            tip={tip}
            // The curve arrives horizontally, whatever the height of the point before.
            angle={beforeTip.x < tip.x ? POINTS_RIGHT : POINTS_LEFT}
            emphasis={data.emphasis}
        />
    );
}
