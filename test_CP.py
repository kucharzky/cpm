import tkinter as tk
from tkinter import ttk, messagebox
import random

class Task:
    def __init__(self, name):
        self.name = name
        self.duration = random.randint(2, 9)
        self.predecessors = []
        self.successors = []
        self.layer = 0
        
        # Wartości CPM do obliczenia
        self.es = 0
        self.ef = 0
        self.ls = 0
        self.lf = 0
        self.slack = 0
        self.is_critical = False

class NodeUI:
    def __init__(self, real_task, rect_id):
        self.real_task = real_task
        self.rect_id = rect_id
        self.selected = False
        self.entries = {}

class CPMGameLearning(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Symulator CPM - Nauka Obliczeń")
        self.geometry("1300x750")
        
        # Podział na panele
        self.left_panel = tk.Frame(self, width=300, bg="#f0f0f0")
        self.left_panel.pack(side=tk.LEFT, fill=tk.Y, padx=10, pady=10)
        
        self.right_panel = tk.Frame(self)
        self.right_panel.pack(side=tk.RIGHT, fill=tk.BOTH, expand=True)
        
        # Tabela na lewym panelu
        tk.Label(self.left_panel, text="Tabela Zadań", font=("Arial", 14, "bold"), bg="#f0f0f0").pack(pady=10)
        
        columns = ("name", "duration", "preds")
        self.tree = ttk.Treeview(self.left_panel, columns=columns, show="headings", height=15)
        self.tree.heading("name", text="Zadanie")
        self.tree.heading("duration", text="Czas")
        self.tree.heading("preds", text="Poprzedniki")
        
        self.tree.column("name", width=60, anchor=tk.CENTER)
        self.tree.column("duration", width=60, anchor=tk.CENTER)
        self.tree.column("preds", width=120, anchor=tk.CENTER)
        self.tree.pack()
        
        # Instrukcja w panelu bocznym
        instructions = (
            "INSTRUKCJA:\n\n"
            "1. Policz Przejście w przód:\n"
            "   Górne rogi to Wczesny Start (ES)\n"
            "   i Wczesny Koniec (EF).\n\n"
            "2. Policz Przejście w tył:\n"
            "   Dolne rogi to Późny Start (LS)\n"
            "   i Późny Koniec (LF).\n\n"
            "3. Środek na dole to Zapas czasu.\n\n"
            "4. Kliknij w bloczki z zerowym\n"
            "   zapasem, by zaznaczyć\n"
            "   ścieżkę krytyczną."
        )
        tk.Label(self.left_panel, text=instructions, justify=tk.LEFT, bg="#f0f0f0", font=("Arial", 10)).pack(pady=20)
        
        # Canvas na prawym panelu
        self.canvas = tk.Canvas(self.right_panel, bg="white")
        self.canvas.pack(fill=tk.BOTH, expand=True, pady=10)
        
        # Przyciski
        self.btn_frame = tk.Frame(self.right_panel)
        self.btn_frame.pack(pady=10)
        
        self.check_btn = tk.Button(self.btn_frame, text="Sprawdź Obliczenia!", font=("Arial", 12, "bold"), bg="#4CAF50", fg="white", command=self.check_solution)
        self.check_btn.pack(side=tk.LEFT, padx=20)
        
        self.new_btn = tk.Button(self.btn_frame, text="Wygeneruj Nowe Zadanie", font=("Arial", 12), command=self.new_game)
        self.new_btn.pack(side=tk.LEFT, padx=20)
        
        self.tasks = {}
        self.ui_nodes = []
        self.new_game()

    def new_game(self):
        self.canvas.delete("all")
        for item in self.tree.get_children():
            self.tree.delete(item)
            
        self.tasks = {}
        self.ui_nodes = []
        
        self.generate_network()
        self.calculate_cpm()
        self.populate_table()
        self.draw_network()

    def generate_network(self):
        num_tasks = random.randint(6, 9)
        names = [chr(65 + i) for i in range(num_tasks)]
        self.tasks = {name: Task(name) for name in names}
        
        for i in range(1, num_tasks):
            name = names[i]
            curr_task = self.tasks[name]
            
            if i < 3 and random.random() < 0.2:
                continue
                
            possible_preds = names[:i]
            num_preds = random.randint(1, min(2, len(possible_preds)))
            preds = random.sample(possible_preds, num_preds)
            
            for p_name in preds:
                p_task = self.tasks[p_name]
                curr_task.predecessors.append(p_task)
                p_task.successors.append(curr_task)
                
        # Obliczanie warstw grafu
        for name in names:
            if not self.tasks[name].predecessors:
                self.tasks[name].layer = 0
                
        changed = True
        while changed:
            changed = False
            for name in names:
                task = self.tasks[name]
                if task.predecessors:
                    max_p = max(p.layer for p in task.predecessors)
                    if task.layer != max_p + 1:
                        task.layer = max_p + 1
                        changed = True
                        
        max_layer = max(t.layer for t in self.tasks.values())
        
        for name in names:
            task = self.tasks[name]
            if not task.successors and task.layer < max_layer:
                higher_layer_tasks = [t for t in self.tasks.values() if t.layer > task.layer]
                if higher_layer_tasks:
                    succ = random.choice(higher_layer_tasks)
                    task.successors.append(succ)
                    succ.predecessors.append(task)

    def calculate_cpm(self):
        layers = sorted(list(set(t.layer for t in self.tasks.values())))
        
        # Forward Pass
        for L in layers:
            for task in self.tasks.values():
                if task.layer == L:
                    if not task.predecessors:
                        task.es = 0
                    else:
                        task.es = max(p.ef for p in task.predecessors)
                    task.ef = task.es + task.duration
                    
        project_duration = max(t.ef for t in self.tasks.values())
        
        # Backward Pass
        for L in reversed(layers):
            for task in self.tasks.values():
                if task.layer == L:
                    if not task.successors:
                        task.lf = project_duration
                    else:
                        task.lf = min(s.ls for s in task.successors)
                    task.ls = task.lf - task.duration
                    task.slack = task.ls - task.es
                    if task.slack == 0:
                        task.is_critical = True

    def populate_table(self):
        sorted_tasks = sorted(self.tasks.values(), key=lambda t: t.name)
        for task in sorted_tasks:
            preds_str = ", ".join([p.name for p in task.predecessors])
            if not preds_str:
                preds_str = "-"
            self.tree.insert("", tk.END, values=(task.name, task.duration, preds_str))

    def draw_network(self):
        x_spacing = 250
        y_spacing = 160
        coords = {}
        
        layer_dict = {}
        for task in self.tasks.values():
            layer_dict.setdefault(task.layer, []).append(task)
            
        for layer, tasks in layer_dict.items():
            x = 120 + layer * x_spacing
            total_y = len(tasks) * y_spacing
            start_y = 300 - (total_y / 2) + (y_spacing / 2)
            
            random.shuffle(tasks)
            
            for row, task in enumerate(tasks):
                y = start_y + row * y_spacing
                coords[task.name] = (x, y)
                
        for task in self.tasks.values():
            x1, y1 = coords[task.name]
            for succ in task.successors:
                x2, y2 = coords[succ.name]
                self.canvas.create_line(x1 + 70, y1, x2 - 70, y2, arrow=tk.LAST, fill="#666", width=2)
                
        for task in self.tasks.values():
            self.draw_learning_node(task, coords[task.name][0], coords[task.name][1])

    def draw_learning_node(self, real_task, x, y):
        width = 140
        height = 90
        x0 = x - width/2
        y0 = y - height/2
        x1 = x + width/2
        y1 = y + height/2
        
        # Rysowanie tła
        rect = self.canvas.create_rectangle(x0, y0, x1, y1, fill="#E3F2FD", outline="#2196F3", width=2)
        
        ui_node = NodeUI(real_task, rect)
        self.ui_nodes.append(ui_node)
        
        # Linie podziału okienka
        self.canvas.create_line(x0, y - 10, x1, y - 10, fill="#2196F3") # Pozioma górna
        self.canvas.create_line(x0, y + 15, x1, y + 15, fill="#2196F3") # Pozioma dolna
        self.canvas.create_line(x0 + 46, y0, x0 + 46, y1, fill="#2196F3") # Pionowa lewa
        self.canvas.create_line(x1 - 46, y0, x1 - 46, y1, fill="#2196F3") # Pionowa prawa

        # Gotowe wartości dla gracza
        self.canvas.create_text(x, y + 2, text=f"Zad. {real_task.name}", font=("Arial", 10, "bold"))
        self.canvas.create_text(x, y - 25, text=f"t = {real_task.duration}", font=("Arial", 9, "bold"), fill="blue")

        def create_entry(px, py, w, key):
            e = tk.Entry(self.canvas, width=w, justify="center", font=("Arial", 10))
            self.canvas.create_window(px, py, window=e)
            ui_node.entries[key] = e
        
        # Góra - rubryki dla gracza (ES, EF)
        create_entry(x0 + 23, y - 25, 3, "es")
        create_entry(x1 - 23, y - 25, 3, "ef")
        
        # Dół - rubryki dla gracza (LS, Zapas, LF)
        create_entry(x0 + 23, y + 30, 3, "ls")
        create_entry(x, y + 30, 3, "slack")
        create_entry(x1 - 23, y + 30, 3, "lf")
        
        # Binding na zaznaczanie
        self.canvas.tag_bind(rect, "<Button-1>", lambda e, n=ui_node: self.on_node_click(n))

    def on_node_click(self, ui_node):
        ui_node.selected = not ui_node.selected
        new_color = "#FFF59D" if ui_node.selected else "#E3F2FD"
        self.canvas.itemconfig(ui_node.rect_id, fill=new_color)

    def check_solution(self):
        errors = []
        missed_critical = []
        wrong_critical = []
        
        for ui_node in self.ui_nodes:
            real = ui_node.real_task
            inputs = {k: v.get().strip() for k, v in ui_node.entries.items()}
            
            fields_to_check = [
                ("es", real.es, "Wczesny Start (ES)"),
                ("ef", real.ef, "Wczesny Koniec (EF)"),
                ("ls", real.ls, "Późny Start (LS)"),
                ("slack", real.slack, "Zapas czasu"),
                ("lf", real.lf, "Późny Koniec (LF)")
            ]
            
            for key, correct_val, label_pl in fields_to_check:
                if not inputs[key]:
                    errors.append(f"Zadanie {real.name}: Pole '{label_pl}' jest puste.")
                    continue
                try:
                    user_val = int(inputs[key])
                    if user_val != correct_val:
                        errors.append(f"Zadanie {real.name}: Błędny {label_pl} (wpisano {user_val}, powino być inaczej).")
                except ValueError:
                    errors.append(f"Zadanie {real.name}: Pole '{label_pl}' nie jest poprawną liczbą.")
                    
            if real.is_critical and not ui_node.selected:
                missed_critical.append(real.name)
            elif not real.is_critical and ui_node.selected:
                wrong_critical.append(real.name)

        if missed_critical:
            errors.append(f"Pominięto zadania na ścieżce krytycznej: {', '.join(missed_critical)}")
        if wrong_critical:
            errors.append(f"Zaznaczono jako krytyczne zadania, które mają zapas: {', '.join(wrong_critical)}")
            
        if errors:
            msg = "Znaleziono błędy:\n\n" + "\n".join(errors[:12])
            if len(errors) > 12:
                msg += f"\n... i {len(errors) - 12} więcej błędów. Popraw najpierw te powyżej!"
            messagebox.showerror("Błędy w rozwiązaniu", msg)
        else:
            messagebox.showinfo("Rewelacja!", "Wszystko policzone perfekcyjnie!\n\n1. Parametry czasowe bez zarzutu.\n2. Ścieżka krytyczna wskazana poprawnie.\n\nKliknij 'Wygeneruj Nowe Zadanie', by kontynuować naukę.")

if __name__ == "__main__":
    app = CPMGameLearning()
    app.mainloop()