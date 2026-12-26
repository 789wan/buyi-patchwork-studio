import { DRAWING_SHAPES, geometricOutline, SHAPE_NAMES, type DrawingShape } from '../geometry/shapes'

export function ShapePicker({ value, line, onChange }: { value: DrawingShape; line: boolean; onChange: (shape: DrawingShape) => void }) {
  return <section className="properties">
    <div className="property-heading"><h3>绘制形状</h3></div>
    <div className="drawing-shapes" aria-label="绘制形状">
      {DRAWING_SHAPES.filter(shape=>line || shape !== 'line').map(shape=>
        <button type="button" key={shape} aria-pressed={value===shape} onClick={()=>onChange(shape)}>
          <svg viewBox="0 0 100 100" width="26" height="26" aria-hidden="true">
            <path d={shape === 'freehand' ? 'M 10 70 C 15 10 50 10 45 50 S 70 95 90 25' : geometricOutline(shape,{x:8,y:8},{x:92,y:shape === 'ellipse' || shape === 'rectangle' || shape === 'roundedRect' ? 68 : 92})!.path}
              fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </svg><span>{SHAPE_NAMES[shape]}</span>
        </button>)}
    </div>
  </section>
}
