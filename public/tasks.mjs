export const columns = [
  { id: 'todo', label: 'To do', caption: 'Ready to pick up' },
  { id: 'doing', label: 'In progress', caption: 'Currently underway' },
  { id: 'done', label: 'Done', caption: 'Finished and checked' },
];

export const demoTasks = [
  { id: 'demo-1', title: 'Draft the kickoff agenda', notes: 'Collect three topics for the fictional Aurora project kickoff.', column: 'todo' },
  { id: 'demo-2', title: 'Choose a demo date', notes: 'Offer two afternoon slots to the sample team.', column: 'todo' },
  { id: 'demo-3', title: 'Sketch the release checklist', notes: 'Capture the review, rollout, and handoff steps.', column: 'doing' },
  { id: 'demo-4', title: 'Review starter mockups', notes: 'Leave notes on the sample landing page before the next check-in.', column: 'doing' },
  { id: 'demo-5', title: 'Publish the project brief', notes: 'The fictional project now has a shared scope and timeline.', column: 'done' },
];

export function taskFields(value) {
  const { title, notes, column } = value ?? {};
  if (typeof title !== 'string' || !title.trim() || title.length > 80 ||
      typeof notes !== 'string' || notes.length > 400 ||
      !columns.some(entry => entry.id === column)) {
    throw new TypeError('Enter a title of 1–80 characters, notes up to 400 characters, and a valid column.');
  }
  return { title: title.trim(), notes: notes.trim(), column };
}
