import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMemo } from "react";
import { useStore } from "../lib/store";
import { numberSteps } from "../lib/steps";
import type { Step } from "../lib/model";

function Row({ step, number }: { step: Step; number: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.id });
  const selected = useStore((s) => s.selectedId === step.id);
  const { select, indent, outdent, moveBlock, deleteStep } = useStore.getState();
  return (
    <li
      ref={setNodeRef}
      className={`row${selected ? " selected" : ""}${isDragging ? " dragging" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition, paddingLeft: 8 + (step.level - 1) * 18 }}
      onClick={() => select(step.id)}
    >
      <span className="grip" {...attributes} {...listeners} title="Drag to reorder">⠿</span>
      <span className="num">{number}</span>
      <span className="label">{step.title.trim() || <span className="ph">Untitled step</span>}</span>
      <span className="actions" onClick={(e) => e.stopPropagation()}>
        <button title="Outdent" onClick={() => outdent(step.id)}>⇤</button>
        <button title="Indent (make sub-step)" onClick={() => indent(step.id)}>⇥</button>
        <button title="Move up (with sub-steps)" onClick={() => moveBlock(step.id, -1)}>↑</button>
        <button title="Move down (with sub-steps)" onClick={() => moveBlock(step.id, 1)}>↓</button>
        <button title="Delete step" onClick={() => deleteStep(step.id)}>✕</button>
      </span>
    </li>
  );
}

export default function StepList() {
  const steps = useStore((s) => s.project.steps);
  const reorder = useStore((s) => s.reorder);
  const numbers = useMemo(() => numberSteps(steps), [steps]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const onDragEnd = (e: DragEndEvent) => {
    if (e.over && e.active.id !== e.over.id) reorder(String(e.active.id), String(e.over.id));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul className="steps">
          {steps.map((s, i) => (
            <Row key={s.id} step={s} number={numbers[i]} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
