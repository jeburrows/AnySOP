import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useMemo, useState } from "react";
import { useStore } from "../lib/store";
import { numberSteps } from "../lib/steps";
import type { Step } from "../lib/model";

function Row({ step, number, onDelete }: { step: Step; number: string; onDelete: (s: Step) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: step.id });
  const selected = useStore((s) => s.selectedId === step.id);
  const { select, indent, outdent, moveBlock } = useStore.getState();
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
        <button title="Delete step" onClick={() => onDelete(step)}>✕</button>
      </span>
    </li>
  );
}

const isEmpty = (s: Step) => !s.title.trim() && !s.instructions.trim() && !s.image && !(s.annotations?.length);

function DeleteDialog({ step, label, onCancel, onConfirm }: { step: Step; label: string; onCancel: () => void; onConfirm: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  const name = step.title.trim() || "Untitled step";
  return (
    <div className="backdrop" onClick={onCancel}>
      <div className="dialog" role="alertdialog" aria-labelledby="delete-title" onClick={(e) => e.stopPropagation()}>
        <h3 id="delete-title">Delete step {label}?</h3>
        <p className="hint">“{name}” and its screenshot and instructions will be removed. Any sub-steps stay and move up a level. You can’t undo this.</p>
        <div className="actions">
          <button autoFocus onClick={onCancel}>Cancel</button>
          <button className="danger" onClick={onConfirm}>Delete</button>
        </div>
      </div>
    </div>
  );
}

export default function StepList() {
  const steps = useStore((s) => s.project.steps);
  const reorder = useStore((s) => s.reorder);
  const numbers = useMemo(() => numberSteps(steps), [steps]);
  const [pending, setPending] = useState<string | null>(null);
  const pendingStep = steps.find((x) => x.id === pending);
  const pendingNumber = pendingStep ? numbers[steps.indexOf(pendingStep)] : "";
  // an empty step is deleted straight away; anything with content asks first
  const requestDelete = (step: Step) => (isEmpty(step) ? useStore.getState().deleteStep(step.id) : setPending(step.id));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const onDragEnd = (e: DragEndEvent) => {
    if (e.over && e.active.id !== e.over.id) reorder(String(e.active.id), String(e.over.id));
  };
  return (
    <>
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={steps.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ul className="steps">
          {steps.map((s, i) => (
            <Row key={s.id} step={s} number={numbers[i]} onDelete={requestDelete} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
    {pendingStep && (
      <DeleteDialog step={pendingStep} label={pendingNumber} onCancel={() => setPending(null)}
        onConfirm={() => { useStore.getState().deleteStep(pendingStep.id); setPending(null); }} />
    )}
    </>
  );
}
