'use strict';

const LAYOUT = {
  xSpacing: 250,
  ySpacing: 160,
  startX: 120,
  centerY: 300,
  nodeHalfWidth: 70,
};

const FIELD_LABELS = {
  es: 'Wczesny Start (ES)',
  ef: 'Wczesny Koniec (EF)',
  ls: 'Późny Start (LS)',
  slack: 'Zapas czasu',
  lf: 'Późny Koniec (LF)',
};

class Task {
  constructor(name) {
    this.name = name;
    this.duration = randomInt(2, 10);
    this.predecessors = [];
    this.successors = [];
    this.layer = 0;
    this.es = 0;
    this.ef = 0;
    this.ls = 0;
    this.lf = 0;
    this.slack = 0;
    this.isCritical = false;
  }
}

class CPMGame {
  constructor() {
    this.tasks = {};
    this.uiNodes = [];
    this.coords = {};

    this.workspace = document.getElementById('workspace');
    this.arrowsLayer = document.getElementById('arrowsLayer');
    this.nodesLayer = document.getElementById('nodesLayer');
    this.taskTableBody = document.getElementById('taskTableBody');
    this.modalOverlay = document.getElementById('modalOverlay');
    this.modalIcon = document.getElementById('modalIcon');
    this.modalTitle = document.getElementById('modalTitle');
    this.modalBody = document.getElementById('modalBody');

    document.getElementById('btnCheck').addEventListener('click', () => this.checkSolution());
    document.getElementById('btnNew').addEventListener('click', () => this.newGame());
    document.getElementById('modalClose').addEventListener('click', () => this.hideModal());
    this.modalOverlay.addEventListener('click', (e) => {
      if (e.target === this.modalOverlay) this.hideModal();
    });

    this.newGame();
  }

  newGame() {
    this.tasks = {};
    this.uiNodes = [];
    this.coords = {};
    this.nodesLayer.innerHTML = '';
    this.clearArrows();
    this.taskTableBody.innerHTML = '';

    this.generateNetwork();
    this.calculateCPM();
    this.populateTable();
    this.drawNetwork();
  }

  generateNetwork() {
    const numTasks = randomInt(6, 9);
    const names = Array.from({ length: numTasks }, (_, i) => String.fromCharCode(65 + i));

    this.tasks = Object.fromEntries(names.map((name) => [name, new Task(name)]));

    for (let i = 1; i < numTasks; i++) {
      const name = names[i];
      const currTask = this.tasks[name];

      if (i < 3 && Math.random() < 0.2) continue;

      const possiblePreds = names.slice(0, i);
      const numPreds = randomInt(1, Math.min(2, possiblePreds.length));
      const preds = shuffle([...possiblePreds]).slice(0, numPreds);

      for (const pName of preds) {
        const pTask = this.tasks[pName];
        currTask.predecessors.push(pTask);
        pTask.successors.push(currTask);
      }
    }

    for (const name of names) {
      if (!this.tasks[name].predecessors.length) {
        this.tasks[name].layer = 0;
      }
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const name of names) {
        const task = this.tasks[name];
        if (task.predecessors.length) {
          const maxP = Math.max(...task.predecessors.map((p) => p.layer));
          if (task.layer !== maxP + 1) {
            task.layer = maxP + 1;
            changed = true;
          }
        }
      }
    }

    const maxLayer = Math.max(...Object.values(this.tasks).map((t) => t.layer));

    for (const name of names) {
      const task = this.tasks[name];
      if (!task.successors.length && task.layer < maxLayer) {
        const higherLayerTasks = Object.values(this.tasks).filter((t) => t.layer > task.layer);
        if (higherLayerTasks.length) {
          const succ = higherLayerTasks[randomInt(0, higherLayerTasks.length - 1)];
          task.successors.push(succ);
          succ.predecessors.push(task);
        }
      }
    }
  }

  calculateCPM() {
    const layers = [...new Set(Object.values(this.tasks).map((t) => t.layer))].sort((a, b) => a - b);

    for (const L of layers) {
      for (const task of Object.values(this.tasks)) {
        if (task.layer !== L) continue;
        task.es = task.predecessors.length
          ? Math.max(...task.predecessors.map((p) => p.ef))
          : 0;
        task.ef = task.es + task.duration;
      }
    }

    const projectDuration = Math.max(...Object.values(this.tasks).map((t) => t.ef));

    for (const L of [...layers].reverse()) {
      for (const task of Object.values(this.tasks)) {
        if (task.layer !== L) continue;
        task.lf = task.successors.length
          ? Math.min(...task.successors.map((s) => s.ls))
          : projectDuration;
        task.ls = task.lf - task.duration;
        task.slack = task.ls - task.es;
        task.isCritical = task.slack === 0;
      }
    }
  }

  populateTable() {
    const sorted = Object.values(this.tasks).sort((a, b) => a.name.localeCompare(b.name));
    for (const task of sorted) {
      const preds = task.predecessors.map((p) => p.name).join(', ') || '-';
      const row = document.createElement('tr');
      row.innerHTML = `<td>${task.name}</td><td>${task.duration}</td><td>${preds}</td>`;
      this.taskTableBody.appendChild(row);
    }
  }

  computeLayout() {
    const layerDict = {};
    for (const task of Object.values(this.tasks)) {
      (layerDict[task.layer] ??= []).push(task);
    }

    const coords = {};
    for (const [layer, tasks] of Object.entries(layerDict)) {
      const x = LAYOUT.startX + Number(layer) * LAYOUT.xSpacing;
      const totalY = tasks.length * LAYOUT.ySpacing;
      const startY = LAYOUT.centerY - totalY / 2 + LAYOUT.ySpacing / 2;
      shuffle(tasks);

      tasks.forEach((task, row) => {
        coords[task.name] = { x, y: startY + row * LAYOUT.ySpacing };
      });
    }

    return coords;
  }

  drawNetwork() {
    this.coords = this.computeLayout();
    this.resizeWorkspace();
    this.drawArrows();
    this.drawNodes();
  }

  resizeWorkspace() {
    const xs = Object.values(this.coords).map((c) => c.x);
    const ys = Object.values(this.coords).map((c) => c.y);
    const minX = Math.min(...xs) - LAYOUT.nodeHalfWidth - 20;
    const maxX = Math.max(...xs) + LAYOUT.nodeHalfWidth + 40;
    const minY = Math.min(...ys) - LAYOUT.nodeHalfWidth;
    const maxY = Math.max(...ys) + LAYOUT.nodeHalfWidth + 20;

    const width = maxX - minX;
    const height = Math.max(maxY - minY, this.workspace.clientHeight);

    this.offsetX = -minX;
    this.offsetY = -minY + 20;

    this.nodesLayer.style.width = `${width}px`;
    this.nodesLayer.style.height = `${height}px`;
    this.arrowsLayer.setAttribute('width', width);
    this.arrowsLayer.setAttribute('height', height);
    this.arrowsLayer.style.width = `${width}px`;
    this.arrowsLayer.style.height = `${height}px`;
  }

  clearArrows() {
    const defs = this.arrowsLayer.querySelector('defs');
    this.arrowsLayer.innerHTML = '';
    if (defs) this.arrowsLayer.appendChild(defs);
  }

  drawArrows() {
    this.clearArrows();

    for (const task of Object.values(this.tasks)) {
      const from = this.coords[task.name];
      for (const succ of task.successors) {
        const to = this.coords[succ.name];
        const x1 = from.x + LAYOUT.nodeHalfWidth + this.offsetX;
        const y1 = from.y + this.offsetY;
        const x2 = to.x - LAYOUT.nodeHalfWidth + this.offsetX;
        const y2 = to.y + this.offsetY;

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        line.setAttribute('class', 'arrow-line');
        this.arrowsLayer.appendChild(line);
      }
    }
  }

  drawNodes() {
    this.uiNodes = [];

    for (const task of Object.values(this.tasks)) {
      const { x, y } = this.coords[task.name];
      const node = this.createNodeElement(task, x + this.offsetX, y + this.offsetY);
      this.nodesLayer.appendChild(node.el);
      this.uiNodes.push(node);
    }
  }

  createNodeElement(task, left, top) {
    const el = document.createElement('div');
    el.className = 'task-node';
    el.dataset.task = task.name;
    el.style.left = `${left - LAYOUT.nodeHalfWidth}px`;
    el.style.top = `${top - 45}px`;

    el.innerHTML = `
      <div class="node-row top">
        <input type="number" class="node-input" data-field="es" aria-label="ES">
        <span class="duration">t = ${task.duration}</span>
        <input type="number" class="node-input" data-field="ef" aria-label="EF">
      </div>
      <div class="node-row middle">
        <span class="task-name">Zad. ${task.name}</span>
      </div>
      <div class="node-row bottom">
        <input type="number" class="node-input" data-field="ls" aria-label="LS">
        <input type="number" class="node-input" data-field="slack" aria-label="Zapas">
        <input type="number" class="node-input" data-field="lf" aria-label="LF">
      </div>
    `;

    const inputs = {};
    el.querySelectorAll('.node-input').forEach((input) => {
      inputs[input.dataset.field] = input;
      input.addEventListener('click', (e) => e.stopPropagation());
      input.addEventListener('mousedown', (e) => e.stopPropagation());
    });

    let selected = false;
    el.addEventListener('click', () => {
      selected = !selected;
      el.classList.toggle('selected', selected);
    });

    return { el, task, inputs, isSelected: () => selected };
  }

  checkSolution() {
    const errors = [];
    const missedCritical = [];
    const wrongCritical = [];

    for (const node of this.uiNodes) {
      const { task, inputs } = node;
      const values = Object.fromEntries(
        Object.entries(inputs).map(([key, input]) => [key, input.value.trim()])
      );

      for (const [key, label] of Object.entries(FIELD_LABELS)) {
        if (!values[key]) {
          errors.push(`Zadanie ${task.name}: Pole '${label}' jest puste.`);
          continue;
        }
        const userVal = Number(values[key]);
        if (!Number.isInteger(userVal)) {
          errors.push(`Zadanie ${task.name}: Pole '${label}' nie jest poprawną liczbą.`);
          continue;
        }
        if (userVal !== task[key]) {
          errors.push(`Zadanie ${task.name}: Błędny ${label}.`);
        }
      }

      if (task.isCritical && !node.isSelected()) {
        missedCritical.push(task.name);
      } else if (!task.isCritical && node.isSelected()) {
        wrongCritical.push(task.name);
      }
    }

    if (missedCritical.length) {
      errors.push(`Pominięto zadania na ścieżce krytycznej: ${missedCritical.join(', ')}`);
    }
    if (wrongCritical.length) {
      errors.push(`Zaznaczono jako krytyczne zadania, które mają zapas: ${wrongCritical.join(', ')}`);
    }

    if (errors.length) {
      this.showErrorModal(errors);
    } else {
      this.showSuccessModal();
    }
  }

  showErrorModal(errors) {
    const displayed = errors.slice(0, 12);
    const remaining = errors.length - displayed.length;

    let body = '<ul>';
    for (const err of displayed) {
      body += `<li>${err}</li>`;
    }
    body += '</ul>';
    if (remaining > 0) {
      body += `<p class="more-errors">... i ${remaining} więcej błędów. Popraw najpierw te powyżej!</p>`;
    }

    this.modalIcon.textContent = '❌';
    this.modalTitle.textContent = 'Błędy w rozwiązaniu';
    this.modalTitle.className = 'modal-title error';
    this.modalBody.innerHTML = body;
    this.modalBody.className = 'modal-body';
    this.showModal();
  }

  showSuccessModal() {
    this.modalIcon.textContent = '🎉';
    this.modalTitle.textContent = 'Rewelacja!';
    this.modalTitle.className = 'modal-title success';
    this.modalBody.className = 'modal-body success-text';
    this.modalBody.innerHTML = `
      <p>Wszystko policzone perfekcyjnie!</p>
      <p>1. Parametry czasowe bez zarzutu.<br>
         2. Ścieżka krytyczna wskazana poprawnie.</p>
      <p>Kliknij <strong>„Wygeneruj Nowe Zadanie”</strong>, by kontynuować naukę.</p>
    `;
    this.showModal();
  }

  showModal() {
    this.modalOverlay.classList.remove('hidden');
  }

  hideModal() {
    this.modalOverlay.classList.add('hidden');
  }
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

document.addEventListener('DOMContentLoaded', () => new CPMGame());
