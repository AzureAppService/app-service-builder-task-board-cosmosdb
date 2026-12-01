import { storage } from './storage.mjs';
import { columns, taskFields } from './tasks.mjs';

const byId = id => document.getElementById(id);
const board = byId('board');
const editor = byId('editor');
const form = byId('task-form');
const status = byId('status');
const error = byId('form-error');
const add = byId('add');
const refresh = byId('refresh');
const remove = byId('remove');
let tasks = [];
let editingId;
let writing = false;

function text(tag, value, className = '') {
  const element = document.createElement(tag);
  element.textContent = value;
  element.className = className;
  return element;
}

function openEditor(task, column = columns[0].id) {
  editingId = task?.id;
  byId('editor-heading').textContent = task ? 'Edit task' : 'New task';
  form.elements.title.value = task?.title ?? '';
  form.elements.notes.value = task?.notes ?? '';
  form.elements.column.value = task?.column ?? column;
  remove.hidden = !task;
  error.textContent = '';
  editor.showModal();
}

function action(label, className, handler) {
  const button = text('button', label, className);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function render() {
  board.replaceChildren(...columns.map(column => {
    const group = tasks.filter(task => task.column === column.id);
    const lane = document.createElement('section');
    lane.className = `lane ${column.id}`;
    lane.setAttribute('aria-labelledby', `column-${column.id}`);
    const heading = document.createElement('header');
    const title = text('h2', column.label);
    title.id = `column-${column.id}`;
    heading.append(title, text('span', String(group.length), 'count'));
    lane.append(heading, text('p', column.caption, 'caption'));
    for (const task of group) {
      const card = document.createElement('article');
      card.className = 'card';
      card.append(text('h3', task.title));
      if (task.notes) card.append(text('p', task.notes));
      const edit = action('Edit', 'edit', () => openEditor(task));
      edit.setAttribute('aria-label', `Edit ${task.title}`);
      card.append(edit);
      lane.append(card);
    }
    if (!group.length) lane.append(text('p', 'No tasks yet', 'empty'));
    const create = action('+ Add task', 'lane-add', () => openEditor(null, column.id));
    create.setAttribute('aria-label', `Add task to ${column.label}`);
    lane.append(create);
    return lane;
  }));
}

async function load() {
  refresh.disabled = add.disabled = true;
  board.inert = true;
  status.textContent = 'Loading board…';
  try {
    tasks = await storage.list();
    render();
    status.textContent = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`;
    board.inert = add.disabled = false;
  } catch (failure) {
    status.textContent = failure.message;
  } finally {
    refresh.disabled = false;
  }
}

async function write(change) {
  writing = true;
  for (const element of form.elements) element.disabled = true;
  error.textContent = '';
  try {
    await change();
    editor.close();
    render();
    status.textContent = `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} · Board updated`;
    add.focus();
  } catch (failure) {
    error.textContent = failure.message;
  } finally {
    for (const element of form.elements) element.disabled = false;
    writing = false;
    if (editor.open) form.elements.title.focus();
  }
}

for (const column of columns) {
  const option = text('option', column.label);
  option.value = column.id;
  form.elements.column.append(option);
}
byId('source').textContent = storage.label;
byId('source').hidden = false;
byId('subtitle').textContent = storage.description;
refresh.hidden = !storage.shared;
add.addEventListener('click', () => openEditor(null));
refresh.addEventListener('click', load);
byId('cancel').addEventListener('click', () => editor.close());
editor.addEventListener('cancel', event => { if (writing) event.preventDefault(); });
form.addEventListener('submit', event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  void write(async () => {
    const saved = await storage.save(taskFields(data), editingId);
    if (editingId) tasks = tasks.map(task => task.id === saved.id ? saved : task);
    else tasks.push(saved);
  });
});
remove.addEventListener('click', () => {
  if (!confirm('Delete this task? This cannot be undone.')) return;
  void write(async () => {
    await storage.remove(editingId);
    tasks = tasks.filter(task => task.id !== editingId);
  });
});
void load();
