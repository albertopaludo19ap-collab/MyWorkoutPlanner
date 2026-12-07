const SUPABASE_URL = "https://fbuvknnpcqzusddjukgx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZidXZrbm5wY3F6dXNkZGp1a2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTM4NzMsImV4cCI6MjExMTM4OTg3M30.S7Af5FCLLg_rE4Mu_X5KYyEAmAEZuq0OQC3z803lNHM";
const FOOD_APP_URL = "https://myfoodplanner.vercel.app";
const LOGO_TORO_URL = "./IMG_2986.jpeg";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const SET_TYPE_EXPLANATIONS = {
  W: "W — Set di riscaldamento: serie leggera di avvicinamento per preparare muscoli e articolazioni prima dei carichi allenanti.",
  N: "Set normale: serie standard eseguita nel range di ripetizioni previsto con tecnica controllata.",
  F: "F — Set a cedimento: serie portata fino all'impossibilità di completare un'altra ripetizione con tecnica pulita.",
  D: "D — Drop Set: raggiunta l'ultima ripetizione, si abbassa subito il peso (15–30%) per continuare senza recupero.",
  X: "Rimuovi set: elimina questa riga dalla tabella dell'esercizio in corso."
};

const state = {
  user: null,
  exercises: [],
  days: [],
  planItems: [],
  logs: [],
  inspectedDayId: null,
  sessionEditorMode: "view",
  activeSessionDayId: null,
  activeTab: "dashboard",
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  sessionRowsByEx: {},
  modalTarget: null
};

const el = (id) => document.getElementById(id);

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 10);
}

function formatDateIT(isoStr) {
  if (!isoStr) return "";
  const parts = String(isoStr).slice(0, 10).split("-");
  if (parts.length !== 3) return isoStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function isCardioExercise(ex) {
  const group = String(ex?.muscle_group || "").toLowerCase();
  const name = String(ex?.name || "").toLowerCase();
  const equip = String(ex?.equipment || "").toLowerCase();
  return (
    group === "cardio" ||
    name.includes("tapis") ||
    name.includes("tapiroulan") ||
    name.includes("cyclette") ||
    name.includes("ellittica") ||
    equip.includes("cardio")
  );
}

function getLimbLabel(mode) {
  if (mode === "arm") return "Mono arto (braccio)";
  if (mode === "leg") return "Mono arto (gamba)";
  return "Bilaterale";
}

function formatRepLabel(mode, minReps, maxReps, fallback = "") {
  const minVal = parseInt(minReps, 10);
  const maxVal = parseInt(maxReps, 10);
  if (mode === "single") {
    return !Number.isNaN(minVal) ? `${minVal}` : (fallback || "10");
  }
  if (!Number.isNaN(minVal) && !Number.isNaN(maxVal)) {
    return `${minVal}-${maxVal}`;
  }
  return fallback || "8-10";
}

function updateRepInputsVisibility() {
  const mode = el("exRepModeSelect")?.value || "single";
  const isSingle = mode === "single";
  el("exSingleRepsBox")?.classList.toggle("hidden", !isSingle);
  el("exRangeMinBox")?.classList.toggle("hidden", isSingle);
  el("exRangeMaxBox")?.classList.toggle("hidden", isSingle);
}

function syncLogoAssets() {
  if (el("authLogoImg")) el("authLogoImg").src = LOGO_TORO_URL;
  if (el("headerLogoImg")) el("headerLogoImg").src = LOGO_TORO_URL;
  if (el("favicon-link")) el("favicon-link").href = LOGO_TORO_URL;
  if (el("apple-icon-link")) el("apple-icon-link").href = LOGO_TORO_URL;
  if (el("foodAppLink")) el("foodAppLink").href = FOOD_APP_URL;
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
  if (tabName === "dashboard") renderDashboardCalendar();
  if (tabName === "session") renderActiveSessionPage();
}

async function handleAuthSession(session) {
  syncLogoAssets();
  state.user = session?.user ?? null;

  if (!state.user) {
    el("authWrapper").classList.remove("hidden");
    el("appSection").classList.add("hidden");
    return;
  }

  el("authWrapper").classList.add("hidden");
  el("appSection").classList.remove("hidden");
  el("authMessage").textContent = "";

  if (!el("sessionDateInput").value) {
    el("sessionDateInput").value = todayISO();
  }

  await loadAllData();
}

async function signIn() {
  el("authMessage").textContent = "";
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  if (!email || !password) {
    el("authMessage").textContent = "Inserisci email e password.";
    return;
  }
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) el("authMessage").textContent = error.message;
}

async function signUp() {
  el("authMessage").textContent = "";
  const email = el("emailInput").value.trim();
  const password = el("passwordInput").value;
  if (!email || !password) {
    el("authMessage").textContent = "Inserisci email e password per registrarti.";
    return;
  }
  const { error } = await supabaseClient.auth.signUp({ email, password });
  if (error) {
    el("authMessage").textContent = error.message;
  } else {
    el("authMessage").style.color = "#10b981";
    el("authMessage").textContent = "Registrazione completata. Controlla la tua email.";
  }
}

async function signOut() {
  await supabaseClient.auth.signOut();
}

async function loadAllData() {
  if (!state.user) return;
  const uid = state.user.id;

  const [exRes, daysRes, itemsRes, logsRes] = await Promise.all([
    supabaseClient.from("workout_exercises").select("*").eq("user_id", uid).order("name", { ascending: true }),
    supabaseClient.from("workout_days").select("*").eq("user_id", uid).order("created_at", { ascending: true }),
    supabaseClient.from("workout_plan_items").select("*").eq("user_id", uid).order("sort_order", { ascending: true }),
    supabaseClient.from("workout_logs").select("*").eq("user_id", uid).order("log_date", { ascending: false }).order("created_at", { ascending: false })
  ]);

  state.exercises = exRes.data || [];
  state.days = daysRes.data || [];
  state.planItems = itemsRes.data || [];
  state.logs = logsRes.data || [];

  renderAll();
}

function getExerciseById(id) {
  return state.exercises.find((e) => e.id === id) || null;
}

function renderAll() {
  renderDashboardCalendar();
  renderSessionsGrid();
  renderSessionDetail();
  renderAssignDaySelect();
  renderExercisesList();
  renderHistory();
  if (state.activeSessionDayId) {
    renderActiveSessionPage();
  }
}

/* 1. DASHBOARD: Solo calendario */
function renderDashboardCalendar() {
  const grid = el("calGrid");
  const label = el("calMonthLabel");
  if (!grid || !label) return;

  const year = state.calYear;
  const month = state.calMonth;
  label.textContent = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(new Date(year, month, 1));

  const trainedDates = new Set(
    state.logs.map((l) => String(l.log_date || "").slice(0, 10)).filter(Boolean)
  );
  const todayStr = todayISO();

  const firstDay = new Date(year, month, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let html = "";
  for (let i = 0; i < startWeekday; i += 1) {
    html += '<div class="cal-cell empty"></div>';
  }

  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const cls = [
      "cal-cell",
      trainedDates.has(iso) ? "trained" : "",
      iso === todayStr ? "today" : ""
    ].filter(Boolean).join(" ");
    html += `<div class="${cls}">${d}</div>`;
  }

  grid.innerHTML = html;
}

/* 2. SCHEDE: Caselle sessioni con crea, modifica, elimina e avvia */
function renderSessionsGrid() {
  const container = el("sessionsTilesGrid");
  if (!container) return;

  if (state.days.length === 0) {
    container.innerHTML = '<div class="muted">Nessuna sessione creata. Creane una qui sopra o carica la scheda 4 giorni.</div>';
    return;
  }

  container.innerHTML = state.days.map((day) => {
    const items = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === day.id);
    return `
      <div class="session-tile">
        <div>
          <div class="session-tile-title">${escapeHtml(day.title)}</div>
          <div class="muted">${escapeHtml(day.focus || "Nessuna descrizione")}</div>
          <div style="margin-top: 6px;">
            <span class="badge">${items.length} esercizi</span>
          </div>
        </div>
        <div class="session-tile-actions">
          <button type="button" class="btn btn-primary" onclick="startSession('${escapeHtml(day.id)}')">Avvia sessione</button>
          <button type="button" class="btn" onclick="openSessionDetail('${escapeHtml(day.id)}')">Esercizi</button>
          <button type="button" class="btn" onclick="editSessionForm('${escapeHtml(day.id)}')">Modifica</button>
          <button type="button" class="btn btn-danger" onclick="deleteSession('${escapeHtml(day.id)}')">Elimina</button>
        </div>
      </div>
    `;
  }).join("");
}

function editSessionForm(dayId) {
  const day = state.days.find((d) => d.id === dayId);
  if (!day) return;
  state.inspectedDayId = day.id;
  state.sessionEditorMode = "edit";

  el("editingSessionIdInput").value = day.id;
  el("dayTitleInput").value = day.title || "";
  el("dayFocusInput").value = day.focus || "";
  el("sessionFormHeading").textContent = "Modifica sessione";
  el("saveDayBtn").textContent = "Aggiorna sessione";
  el("cancelEditDayBtn").classList.remove("hidden");

  renderSessionDetail();
  el("sessionDetailCard")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetSessionForm() {
  el("editingSessionIdInput").value = "";
  el("dayTitleInput").value = "";
  el("dayFocusInput").value = "";
  el("sessionFormHeading").textContent = "Nuova sessione di allenamento";
  el("saveDayBtn").textContent = "Crea sessione";
  el("cancelEditDayBtn").classList.add("hidden");
  state.sessionEditorMode = "view";
  renderSessionDetail();
}

async function saveSessionDay() {
  el("planStatus").textContent = "";
  const editId = el("editingSessionIdInput").value.trim();
  const title = el("dayTitleInput").value.trim();
  const focus = el("dayFocusInput").value.trim();

  if (!title) {
    el("planStatus").textContent = "Inserisci il titolo della sessione.";
    return;
  }

  if (editId) {
    const { error } = await supabaseClient
      .from("workout_days")
      .update({ title, focus })
      .eq("id", editId)
      .eq("user_id", state.user.id);

    if (error) {
      el("planStatus").textContent = `Errore aggiornamento: ${error.message}`;
      return;
    }
    el("planStatus").textContent = "Sessione aggiornata.";
  } else {
    const { error } = await supabaseClient
      .from("workout_days")
      .insert({ user_id: state.user.id, title, focus });

    if (error) {
      el("planStatus").textContent = `Errore creazione: ${error.message}`;
      return;
    }
    el("planStatus").textContent = "Nuova sessione creata.";
  }

  resetSessionForm();
  await loadAllData();
}

async function saveInlineSessionMeta() {
  if (!state.inspectedDayId) return;
  const title = el("inlineEditTitleInput")?.value.trim() || "";
  const focus = el("inlineEditFocusInput")?.value.trim() || "";
  if (!title) {
    el("planStatus").textContent = "Inserisci un titolo valido.";
    return;
  }
  const { error } = await supabaseClient
    .from("workout_days")
    .update({ title, focus })
    .eq("id", state.inspectedDayId)
    .eq("user_id", state.user.id);

  if (error) {
    el("planStatus").textContent = `Errore salvataggio: ${error.message}`;
    return;
  }
  el("planStatus").textContent = "Titolo e focus salvati.";
  await loadAllData();
}

function openSessionDetail(dayId) {
  state.inspectedDayId = dayId;
  state.sessionEditorMode = "edit";
  renderSessionDetail();
  el("sessionDetailCard")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderSessionDetail() {
  const card = el("sessionDetailCard");
  if (!card) return;
  const day = state.days.find((d) => d.id === state.inspectedDayId);
  if (!day) {
    card.classList.add("hidden");
    return;
  }

  card.classList.remove("hidden");
  el("sessionDetailTitle").textContent = `Modifica sessione — ${day.title}`;

  const editBox = el("sessionEditFieldsBox");
  if (editBox) {
    editBox.classList.toggle("hidden", state.sessionEditorMode !== "edit");
    if (el("inlineEditTitleInput")) el("inlineEditTitleInput").value = day.title || "";
    if (el("inlineEditFocusInput")) el("inlineEditFocusInput").value = day.focus || "";
  }

  const addSelect = el("addExToSessionSelect");
  if (addSelect) {
    addSelect.innerHTML =
      '<option value="">Seleziona esercizio dal catalogo...</option>' +
      state.exercises.map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.name)} (${escapeHtml(e.muscle_group || "")})</option>`).join("");
  }

  const items = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === day.id);
  if (items.length === 0) {
    el("planItemsList").innerHTML = '<div class="muted">Nessun esercizio in questa sessione. Aggiungine uno dal menu qui sopra.</div>';
    return;
  }

  el("planItemsList").innerHTML = items.map((item) => {
    const ex = getExerciseById(item.exercise_id);
    if (!ex) return "";
    const repLabel = formatRepLabel(item.rep_mode || ex.rep_mode, item.rep_min ?? ex.rep_min, item.rep_max ?? ex.rep_max, item.target_reps);
    return `
      <div class="list-item" style="flex-wrap: wrap;">
        <div style="flex: 1; min-width: 210px;">
          <strong>${escapeHtml(ex.name)}</strong>
          <div style="margin-top: 6px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
            <label style="margin: 0; font-size: 0.72rem;">Serie:
              <input id="item-sets-${escapeHtml(item.id)}" type="number" min="1" max="20" value="${escapeHtml(item.target_sets ?? 3)}" style="width: 62px; margin-bottom: 0; padding: 5px 7px;" />
            </label>
            <label style="margin: 0; font-size: 0.72rem;">Reps:
              <input id="item-reps-${escapeHtml(item.id)}" type="text" value="${escapeHtml(repLabel)}" style="width: 74px; margin-bottom: 0; padding: 5px 7px;" />
            </label>
            <label style="margin: 0; font-size: 0.72rem;">Rec (s):
              <input id="item-rest-${escapeHtml(item.id)}" type="number" min="0" max="600" value="${escapeHtml(item.rest_seconds ?? 90)}" style="width: 72px; margin-bottom: 0; padding: 5px 7px;" />
            </label>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary" onclick="updatePlanItemRow('${escapeHtml(item.id)}')">Salva</button>
          <button type="button" class="btn btn-danger" onclick="removePlanItem('${escapeHtml(item.id)}')">Rimuovi</button>
        </div>
      </div>
    `;
  }).join("");
}

async function addExerciseToInspectedSession() {
  if (!state.inspectedDayId) return;
  const exId = el("addExToSessionSelect")?.value;
  if (!exId) {
    el("planStatus").textContent = "Seleziona un esercizio da aggiungere.";
    return;
  }
  const ex = getExerciseById(exId);
  if (!ex) return;

  const existingCount = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === state.inspectedDayId).length;
  const sets = ex.default_sets || 3;
  const repMode = ex.rep_mode || "range";
  const minR = ex.rep_min ?? 8;
  const maxR = ex.rep_max ?? 10;
  const targetReps = repMode === "single" ? `${minR}` : `${minR}-${maxR}`;

  const { error } = await supabaseClient.from("workout_plan_items").insert({
    user_id: state.user.id,
    day_id: state.inspectedDayId,
    workout_day_id: state.inspectedDayId,
    exercise_id: ex.id,
    target_sets: sets,
    target_reps: targetReps,
    rep_mode: repMode,
    rep_min: minR,
    rep_max: maxR,
    rest_seconds: ex.default_rest_seconds ?? 90,
    sort_order: existingCount
  });

  if (error) {
    el("planStatus").textContent = `Errore aggiunta esercizio: ${error.message}`;
    return;
  }
  el("planStatus").textContent = `"${ex.name}" aggiunto alla sessione.`;
  await loadAllData();
}

async function updatePlanItemRow(itemId) {
  const target_sets = parseInt(document.getElementById(`item-sets-${itemId}`)?.value, 10) || 3;
  const rawReps = String(document.getElementById(`item-reps-${itemId}`)?.value || "8-10").trim();
  const rest_seconds = parseInt(document.getElementById(`item-rest-${itemId}`)?.value, 10) || 90;

  let rep_mode = "single";
  let rep_min = parseInt(rawReps, 10) || 10;
  let rep_max = rep_min;
  if (rawReps.includes("-")) {
    const parts = rawReps.split("-");
    rep_mode = "range";
    rep_min = parseInt(parts[0], 10) || 8;
    rep_max = parseInt(parts[1], 10) || rep_min;
  }

  const { error } = await supabaseClient
    .from("workout_plan_items")
    .update({
      target_sets,
      target_reps: rawReps,
      rep_mode,
      rep_min,
      rep_max,
      rest_seconds
    })
    .eq("id", itemId)
    .eq("user_id", state.user.id);

  if (error) {
    el("planStatus").textContent = `Errore salvataggio esercizio: ${error.message}`;
    return;
  }
  el("planStatus").textContent = "Esercizio nella sessione aggiornato.";
  await loadAllData();
}

async function removePlanItem(itemId) {
  await supabaseClient.from("workout_plan_items").delete().eq("id", itemId).eq("user_id", state.user.id);
  await loadAllData();
}

async function deleteSession(dayId) {
  await supabaseClient.from("workout_plan_items").delete().eq("day_id", dayId).eq("user_id", state.user.id);
  const { error } = await supabaseClient.from("workout_days").delete().eq("id", dayId).eq("user_id", state.user.id);
  if (error) {
    el("planStatus").textContent = `Errore eliminazione: ${error.message}`;
    return;
  }
  if (state.inspectedDayId === dayId) state.inspectedDayId = null;
  if (state.activeSessionDayId === dayId) {
    state.activeSessionDayId = null;
    el("activeSessionTabBtn").classList.add("hidden");
  }
  await loadAllData();
}

/* 3. SESSIONE IN CORSO */
function startSession(dayId) {
  const day = state.days.find((d) => d.id === dayId);
  if (!day) return;

  state.activeSessionDayId = dayId;
  state.sessionRowsByEx = {};
  el("sessionDateInput").value = todayISO();
  el("activeSessionTabBtn").classList.remove("hidden");
  setActiveTab("session");
  renderActiveSessionPage();
}

function getBestPreviousKg(exerciseId, setNum, activeDate) {
  const matching = state.logs.filter(
    (l) => l.exercise_id === exerciseId && String(l.log_date).slice(0, 10) !== activeDate
  );
  if (matching.length === 0) return null;

  const sameSetLogs = matching.filter((l) => Number(l.set_number) === Number(setNum));
  const pool = sameSetLogs.length > 0 ? sameSetLogs : matching;

  let maxKg = null;
  pool.forEach((l) => {
    const val = parseFloat(l.weight_kg);
    if (!Number.isNaN(val) && (maxKg === null || val > maxKg)) {
      maxKg = val;
    }
  });
  return maxKg;
}

function getPreviousCardioLog(exerciseId, activeDate) {
  return state.logs.find(
    (l) => l.exercise_id === exerciseId && String(l.log_date).slice(0, 10) !== activeDate
  ) || null;
}

function ensureRowsForExercise(ex, planItem, activeDate) {
  if (state.sessionRowsByEx[ex.id]) return state.sessionRowsByEx[ex.id];

  const targetSets = planItem?.target_sets || ex.default_sets || 3;
  const repMode = planItem?.rep_mode || ex.rep_mode || "range";
  const repMin = planItem?.rep_min ?? ex.rep_min ?? 8;
  const repMax = planItem?.rep_max ?? ex.rep_max ?? 10;
  const repLabel = formatRepLabel(repMode, repMin, repMax, planItem?.target_reps);

  const todayExLogs = state.logs.filter(
    (l) => l.exercise_id === ex.id && String(l.log_date).slice(0, 10) === activeDate
  );
  const bySet = new Map();
  todayExLogs.forEach((l) => {
    if (!bySet.has(Number(l.set_number))) bySet.set(Number(l.set_number), l);
  });

  const rows = [
    {
      id: `${ex.id}-w`,
      setNum: 0,
      type: "W",
      displayLabel: "W",
      kg: bySet.get(0)?.weight_kg ?? "",
      repTarget: `${repMin}`,
      note: bySet.get(0)?.notes ?? "",
      saved: bySet.has(0)
    }
  ];

  for (let s = 1; s <= targetSets; s += 1) {
    const existing = bySet.get(s);
    rows.push({
      id: `${ex.id}-s${s}`,
      setNum: s,
      type: "N",
      displayLabel: String(s),
      kg: existing?.weight_kg ?? "",
      repTarget: repLabel,
      note: existing?.notes ?? "",
      saved: Boolean(existing)
    });
  }

  state.sessionRowsByEx[ex.id] = rows;
  return rows;
}

function renderActiveSessionPage() {
  const container = el("activeSessionExercisesContainer");
  if (!container) return;

  const day = state.days.find((d) => d.id === state.activeSessionDayId);
  if (!day) {
    container.innerHTML = '<div class="muted">Nessuna sessione avviata.</div>';
    return;
  }

  el("activeSessionHeading").textContent = `Sessione in corso — ${day.title}`;
  el("activeSessionSub").textContent = day.focus || "Completa gli esercizi qui sotto";

  const activeDate = el("sessionDateInput")?.value || todayISO();
  const items = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === day.id);

  if (items.length === 0) {
    container.innerHTML = '<div class="card"><div class="muted">Questa sessione non ha esercizi assegnati.</div></div>';
    return;
  }

  container.innerHTML = items.map((item, idx) => {
    const ex = getExerciseById(item.exercise_id);
    if (!ex) return "";

    if (isCardioExercise(ex)) {
      const todayCardio = state.logs.find(
        (l) => l.exercise_id === ex.id && String(l.log_date).slice(0, 10) === activeDate
      );
      const prevCardio = getPreviousCardioLog(ex.id, activeDate);
      return `
        <div class="workout-ex-box">
          <div class="workout-ex-top">
            <div>
              <strong style="font-size: 1rem;">${idx + 1}. ${escapeHtml(ex.name)}</strong>
              <div class="muted">Cardio · ${escapeHtml(ex.equipment || "Cardio")}</div>
            </div>
            <span class="badge badge-sec">${idx + 1} DI ${items.length}</span>
          </div>
          ${prevCardio ? `<div class="muted" style="margin-bottom: 8px; color: var(--secondary);">Precedente (${formatDateIT(prevCardio.log_date)}): ${escapeHtml(prevCardio.notes || `${prevCardio.reps} min · ${prevCardio.weight_kg}%`)}</div>` : ""}
          <div class="grid-3">
            <div>
              <label for="cardio-min-${escapeHtml(ex.id)}">Minuti</label>
              <input id="cardio-min-${escapeHtml(ex.id)}" type="number" min="1" max="300" value="${escapeHtml(todayCardio?.reps ?? "")}" placeholder="Es. 15" />
            </div>
            <div>
              <label for="cardio-inc-${escapeHtml(ex.id)}">Pendenza (%)</label>
              <input id="cardio-inc-${escapeHtml(ex.id)}" type="number" step="0.5" min="0" max="40" value="${escapeHtml(todayCardio?.weight_kg ?? "")}" placeholder="Es. 6" />
            </div>
            <div>
              <label for="cardio-km-${escapeHtml(ex.id)}">Km</label>
              <input id="cardio-km-${escapeHtml(ex.id)}" type="number" step="0.01" min="0" max="200" placeholder="Es. 1.50" />
            </div>
          </div>
          <button type="button" class="btn btn-primary" onclick="saveCardioExercise('${escapeHtml(ex.id)}')">
            ${todayCardio ? "Aggiorna cardio" : "Salva cardio"}
          </button>
        </div>
      `;
    }

    const rows = ensureRowsForExercise(ex, item, activeDate);
    const workRows = rows.filter((r) => r.type !== "W");
    const doneCount = workRows.filter((r) => r.saved).length;
    const progressPct = workRows.length > 0 ? Math.round((doneCount / workRows.length) * 100) : 0;

    const rowsHtml = rows.map((row, rIdx) => {
      const prevMaxKg = getBestPreviousKg(ex.id, row.setNum, activeDate);
      const currentKgVal = parseFloat(row.kg);
      let shownPrev = prevMaxKg !== null ? `${prevMaxKg} kg` : "-";
      if (!Number.isNaN(currentKgVal) && (prevMaxKg === null || currentKgVal > prevMaxKg)) {
        shownPrev = `${currentKgVal} kg`;
      }

      const typeClass = row.type === "F" ? "type-F" : row.type === "D" ? "type-D" : "";

      return `
        <tr>
          <td>
            <button type="button" class="serie-badge-btn ${typeClass}"
              onclick="openSetTypeModal('${escapeHtml(ex.id)}', ${rIdx})"
              title="Cambia tipo di set">
              ${escapeHtml(row.displayLabel)}
            </button>
          </td>
          <td>
            <div class="stepper-cell">
              <button type="button" class="step-btn minus" onclick="stepRowKg('${escapeHtml(ex.id)}', ${rIdx}, -2.5)">-</button>
              <input type="number" step="0.5" min="0" class="cell-input"
                value="${escapeHtml(row.kg)}"
                placeholder="-"
                onchange="updateRowKg('${escapeHtml(ex.id)}', ${rIdx}, this.value)" />
              <button type="button" class="step-btn plus" onclick="stepRowKg('${escapeHtml(ex.id)}', ${rIdx}, 2.5)">+</button>
            </div>
          </td>
          <td>
            <span style="font-weight: 700;">${escapeHtml(row.repTarget)}</span>
          </td>
          <td>
            <span class="prev-val-text">${escapeHtml(shownPrev)}</span>
          </td>
          <td>
            <input type="text" class="note-cell-input"
              value="${escapeHtml(row.note)}"
              placeholder="Note..."
              onchange="updateRowNote('${escapeHtml(ex.id)}', ${rIdx}, this.value)" />
          </td>
          <td>
            <button type="button" class="btn ${row.saved ? "btn-secondary" : "btn-primary"}" style="padding: 5px 9px; font-size: 0.76rem;"
              onclick="saveWeightSetRow('${escapeHtml(ex.id)}', ${rIdx})">
              ${row.saved ? "✓" : "Salva"}
            </button>
          </td>
        </tr>
      `;
    }).join("");

    return `
      <div class="workout-ex-box">
        <div class="workout-ex-top">
          <div>
            <strong style="font-size: 1rem;">${idx + 1}. ${escapeHtml(ex.name)}</strong>
            <div class="muted">
              ${escapeHtml(ex.muscle_group || "")} ${ex.sub_focus ? `· ${escapeHtml(ex.sub_focus)}` : ""} · ${escapeHtml(getLimbLabel(ex.limb_mode))} · Rec ${escapeHtml(item.rest_seconds ?? ex.default_rest_seconds ?? 90)}s
            </div>
          </div>
          <span class="badge badge-sec">${idx + 1} DI ${items.length}</span>
        </div>

        <div class="progress-bar-track">
          <div class="progress-bar-fill" style="width: ${progressPct}%;"></div>
        </div>

        <div class="sheet-table-wrap">
          <table class="sheet-table">
            <thead>
              <tr>
                <th>SERIE</th>
                <th>KG</th>
                <th>INTERVALLO DI RIPETIZIONI</th>
                <th>REP_PREC</th>
                <th>NOTE</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>

        <div class="btn-row" style="margin-top: 10px;">
          <button type="button" class="btn" style="padding: 6px 10px; font-size: 0.8rem;" onclick="addSetRowToExercise('${escapeHtml(ex.id)}')">+ Aggiungi serie</button>
        </div>
      </div>
    `;
  }).join("");
}

function stepRowKg(exId, rowIdx, delta) {
  const rows = state.sessionRowsByEx[exId];
  if (!rows || !rows[rowIdx]) return;
  const cur = parseFloat(rows[rowIdx].kg) || 0;
  const next = Math.max(0, Math.round((cur + delta) * 10) / 10);
  rows[rowIdx].kg = next;
  renderActiveSessionPage();
}

function updateRowKg(exId, rowIdx, val) {
  const rows = state.sessionRowsByEx[exId];
  if (!rows || !rows[rowIdx]) return;
  rows[rowIdx].kg = val === "" ? "" : parseFloat(val);
  renderActiveSessionPage();
}

function updateRowNote(exId, rowIdx, val) {
  const rows = state.sessionRowsByEx[exId];
  if (!rows || !rows[rowIdx]) return;
  rows[rowIdx].note = val;
}

function addSetRowToExercise(exId) {
  const rows = state.sessionRowsByEx[exId];
  if (!rows) return;
  const workCount = rows.filter((r) => r.type !== "W").length;
  const nextNum = workCount + 1;
  const lastWork = rows[rows.length - 1];
  rows.push({
    id: `${exId}-s${Date.now()}`,
    setNum: nextNum,
    type: "N",
    displayLabel: String(nextNum),
    kg: lastWork?.kg ?? "",
    repTarget: lastWork?.repTarget ?? "8-10",
    note: "",
    saved: false
  });
  renderActiveSessionPage();
}

/* Modale Seleziona Tipo di Set + Punto di domanda */
function openSetTypeModal(exId, rowIdx) {
  const rows = state.sessionRowsByEx[exId];
  if (!rows || !rows[rowIdx]) return;
  state.modalTarget = { exId, rowIdx };
  const row = rows[rowIdx];
  el("modalNormalNumber").textContent = row.setNum > 0 ? String(row.setNum) : "1";
  el("setTypeHelpBox").classList.add("hidden");
  el("setTypeHelpBox").textContent = "";
  el("setTypeModal").classList.remove("hidden");
}

function closeSetTypeModal() {
  el("setTypeModal").classList.add("hidden");
  state.modalTarget = null;
}

function applySetTypeSelection(typeCode) {
  if (!state.modalTarget) return;
  const { exId, rowIdx } = state.modalTarget;
  const rows = state.sessionRowsByEx[exId];
  if (!rows || !rows[rowIdx]) return;

  if (typeCode === "X") {
    rows.splice(rowIdx, 1);
  } else {
    rows[rowIdx].type = typeCode;
    if (typeCode === "W") {
      rows[rowIdx].setNum = 0;
      rows[rowIdx].displayLabel = "W";
    } else if (typeCode === "N") {
      const normalIdx = rows.filter((r, i) => i <= rowIdx && r.type !== "W").length || 1;
      rows[rowIdx].setNum = normalIdx;
      rows[rowIdx].displayLabel = String(normalIdx);
    } else {
      rows[rowIdx].displayLabel = typeCode;
    }
  }

  closeSetTypeModal();
  renderActiveSessionPage();
}

async function saveWeightSetRow(exId, rowIdx) {
  const rows = state.sessionRowsByEx[exId];
  const ex = getExerciseById(exId);
  if (!rows || !rows[rowIdx] || !ex) return;

  const row = rows[rowIdx];
  const kgVal = parseFloat(row.kg);
  if (Number.isNaN(kgVal)) {
    el("sessionStatus").textContent = "Inserisci prima i KG nella riga prima di salvare.";
    return;
  }

  const log_date = el("sessionDateInput")?.value || todayISO();
  const parsedReps = parseInt(String(row.repTarget).split("-").pop(), 10) || 10;
  const typeTag = row.type !== "N" && row.type !== "W" ? `[${row.type}] ` : "";
  const fullNotes = `${typeTag}${row.note || ""}`.trim();

  const payload = {
    user_id: state.user.id,
    exercise_id: exId,
    log_date,
    set_number: Number(row.setNum),
    weight_kg: kgVal,
    reps: parsedReps,
    limb_mode: ex.limb_mode || "bilateral",
    is_unilateral: (ex.limb_mode || "bilateral") !== "bilateral",
    notes: fullNotes
  };

  let { error } = await supabaseClient.from("workout_logs").insert(payload);
  if (error) {
    const fb = await supabaseClient.from("workout_logs").insert({
      user_id: state.user.id,
      exercise_id: exId,
      log_date,
      set_number: Number(row.setNum),
      weight_kg: kgVal,
      reps: parsedReps,
      notes: fullNotes
    });
    error = fb.error;
  }

  if (error) {
    el("sessionStatus").textContent = `Errore salvataggio: ${error.message}`;
    return;
  }

  row.saved = true;
  el("sessionStatus").textContent = `Serie ${row.displayLabel} salvata (${kgVal} kg).`;
  await loadAllData();
}

async function saveCardioExercise(exId) {
  const log_date = el("sessionDateInput")?.value || todayISO();
  const minVal = parseInt(document.getElementById(`cardio-min-${exId}`)?.value, 10);
  const incVal = parseFloat(document.getElementById(`cardio-inc-${exId}`)?.value);
  const kmVal = parseFloat(document.getElementById(`cardio-km-${exId}`)?.value);

  if (Number.isNaN(minVal)) {
    el("sessionStatus").textContent = "Inserisci almeno i minuti per l'esercizio cardio.";
    return;
  }

  const parts = [`${minVal} min`];
  if (!Number.isNaN(incVal)) parts.push(`Pendenza ${incVal}%`);
  if (!Number.isNaN(kmVal)) parts.push(`${kmVal} km`);
  const summary = parts.join(" · ");

  const payload = {
    user_id: state.user.id,
    exercise_id: exId,
    log_date,
    set_number: 0,
    weight_kg: Number.isNaN(incVal) ? 0 : incVal,
    reps: minVal,
    notes: summary
  };

  const { error } = await supabaseClient.from("workout_logs").insert(payload);
  if (error) {
    el("sessionStatus").textContent = `Errore cardio: ${error.message}`;
    return;
  }

  el("sessionStatus").textContent = `Cardio salvato: ${summary}`;
  await loadAllData();
}

/* 4. ESERCIZI */
function renderAssignDaySelect() {
  const select = el("exAssignDaySelect");
  if (!select) return;
  const prev = select.value;
  select.innerHTML =
    '<option value="">Nessuna scheda (solo catalogo)</option>' +
    state.days.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.title)}</option>`).join("");
  if (prev && state.days.some((d) => d.id === prev)) select.value = prev;
}

function renderExercisesList() {
  const container = el("exercisesList");
  const histFilter = el("historyFilterSelect");
  if (!container) return;

  if (histFilter) {
    const prev = histFilter.value;
    histFilter.innerHTML =
      '<option value="">Tutti gli esercizi</option>' +
      state.exercises.map((e) => `<option value="${escapeHtml(e.id)}">${escapeHtml(e.name)}</option>`).join("");
    if (prev && state.exercises.some((e) => e.id === prev)) histFilter.value = prev;
  }

  if (state.exercises.length === 0) {
    container.innerHTML = '<div class="muted">Nessun esercizio presente a catalogo.</div>';
    return;
  }

  container.innerHTML = state.exercises.map((ex) => {
    const repLabel = formatRepLabel(ex.rep_mode, ex.rep_min, ex.rep_max);
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(ex.name)}</strong>
          <div>
            ${ex.muscle_group ? `<span class="badge">${escapeHtml(ex.muscle_group)}</span>` : ""}
            ${ex.sub_focus ? `<span class="badge">${escapeHtml(ex.sub_focus)}</span>` : ""}
            ${ex.equipment ? `<span class="badge badge-sec">${escapeHtml(ex.equipment)}</span>` : ""}
            <span class="badge">${escapeHtml(ex.default_sets || 3)} serie · ${escapeHtml(repLabel)} reps</span>
            <span class="badge">${escapeHtml(getLimbLabel(ex.limb_mode))}</span>
            <span class="badge">Rec ${escapeHtml(ex.default_rest_seconds ?? 90)}s</span>
          </div>
          ${ex.notes ? `<div class="muted" style="margin-top: 4px;">${escapeHtml(ex.notes)}</div>` : ""}
        </div>
        <button type="button" class="btn btn-danger" onclick="deleteExercise('${escapeHtml(ex.id)}')">Elimina</button>
      </div>
    `;
  }).join("");
}

async function addExercise() {
  el("exStatus").textContent = "";
  const name = el("exNameInput").value.trim();
  const muscle_group = el("exGroupInput").value;
  const sub_focus = el("exSubFocusInput").value.trim();
  const equipment = el("exEquipInput").value;
  const default_sets = parseInt(el("exDefaultSetsInput").value, 10) || 3;
  const rep_mode = el("exRepModeSelect").value || "single";
  const singleVal = parseInt(el("exSingleRepsInput").value, 10) || 10;
  const rep_min = rep_mode === "single" ? singleVal : (parseInt(el("exRepMinInput").value, 10) || 8);
  const rep_max = rep_mode === "single" ? singleVal : (parseInt(el("exRepMaxInput").value, 10) || 10);
  const limb_mode = el("exUnilateralSelect").value || "bilateral";
  const default_rest_seconds = parseInt(el("exDefaultRestInput").value, 10) || 90;
  const targetDayId = el("exAssignDaySelect").value;
  const notes = el("exNotesInput").value.trim();

  if (!name) {
    el("exStatus").textContent = "Inserisci il nome dell'esercizio.";
    return;
  }

  const fullPayload = {
    user_id: state.user.id,
    name,
    muscle_group,
    sub_focus,
    equipment,
    default_sets,
    rep_mode,
    rep_min,
    rep_max,
    limb_mode,
    is_unilateral: limb_mode !== "bilateral",
    default_rest_seconds,
    notes
  };

  let { data: createdEx, error } = await supabaseClient
    .from("workout_exercises")
    .insert(fullPayload)
    .select()
    .single();

  if (error) {
    const fb = await supabaseClient
      .from("workout_exercises")
      .insert({ user_id: state.user.id, name, muscle_group, sub_focus, equipment, notes })
      .select()
      .single();
    createdEx = fb.data;
    error = fb.error;
  }

  if (error) {
    el("exStatus").textContent = `Errore: ${error.message}`;
    return;
  }

  if (targetDayId && createdEx?.id) {
    const existingCount = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === targetDayId).length;
    const target_reps = rep_mode === "single" ? `${rep_min}` : `${rep_min}-${rep_max}`;
    await supabaseClient.from("workout_plan_items").insert({
      user_id: state.user.id,
      day_id: targetDayId,
      workout_day_id: targetDayId,
      exercise_id: createdEx.id,
      target_sets: default_sets,
      target_reps,
      rep_mode,
      rep_min,
      rep_max,
      rest_seconds: default_rest_seconds,
      sort_order: existingCount
    });
  }

  el("exNameInput").value = "";
  el("exSubFocusInput").value = "";
  el("exNotesInput").value = "";
  el("exStatus").textContent = targetDayId ? "Esercizio salvato e aggiunto alla scheda!" : "Esercizio salvato!";
  await loadAllData();
}

async function deleteExercise(id) {
  await supabaseClient.from("workout_exercises").delete().eq("id", id).eq("user_id", state.user.id);
  await loadAllData();
}

/* Caricamento rapido scheda 4 giorni */
async function seedDefaultWorkoutPlan() {
  if (!state.user) return;
  const uid = state.user.id;
  el("planStatus").textContent = "Caricamento scheda 4 giorni in corso...";

  const specs = [
    { name: "Tapis roulant", group: "Cardio", focus: "Cardio inclinazione", equip: "Corpo libero / Cardio", sets: 1, mode: "single", min: 15, max: 15, limb: "bilateral", rest: 0 },
    { name: "Panca piana", group: "Petto", focus: "Petto generale", equip: "Bilanciere", sets: 4, mode: "range", min: 6, max: 8, limb: "bilateral", rest: 120 },
    { name: "Spinte panca inclinata 30°", group: "Petto", focus: "Petto alto", equip: "Manubri", sets: 3, mode: "range", min: 8, max: 10, limb: "bilateral", rest: 90 },
    { name: "Croci ai cavi", group: "Petto", focus: "Adduzione", equip: "Cavi", sets: 3, mode: "range", min: 10, max: 15, limb: "bilateral", rest: 60 },
    { name: "Alzate laterali", group: "Deltoidi", focus: "Deltoide laterale", equip: "Manubri", sets: 4, mode: "range", min: 10, max: 15, limb: "arm", rest: 60 },
    { name: "Reverse pec deck", group: "Deltoidi", focus: "Deltoide posteriore", equip: "Macchinario", sets: 3, mode: "range", min: 12, max: 15, limb: "bilateral", rest: 60 },
    { name: "Circuito Addominali A", group: "Core", focus: "Crunch cavi, leg raise, russian twist, plank", equip: "Cavi", sets: 3, mode: "range", min: 10, max: 15, limb: "bilateral", rest: 75 },

    { name: "Lat machine", group: "Dorso", focus: "Ampiezza dorsale", equip: "Macchinario", sets: 4, mode: "range", min: 6, max: 10, limb: "bilateral", rest: 120 },
    { name: "Seal Row presa larga", group: "Dorso", focus: "Presa larga oltre le spalle", equip: "Bilanciere", sets: 4, mode: "range", min: 6, max: 10, limb: "bilateral", rest: 120 },
    { name: "Rematore singolo", group: "Dorso", focus: "Spessore unilaterale", equip: "Manubri", sets: 3, mode: "range", min: 8, max: 12, limb: "arm", rest: 75 },
    { name: "Pulldown braccia tese", group: "Dorso", focus: "Gran dorsale", equip: "Cavi", sets: 3, mode: "range", min: 12, max: 15, limb: "bilateral", rest: 60 },
    { name: "Circuito Addominali B", group: "Core", focus: "Crunch inverso, side plank, dead bug", equip: "Corpo libero / Cardio", sets: 3, mode: "range", min: 10, max: 15, limb: "bilateral", rest: 75 },

    { name: "Curl bilanciere EZ", group: "Bicipiti", focus: "Capo lungo", equip: "Bilanciere", sets: 3, mode: "range", min: 6, max: 10, limb: "bilateral", rest: 90 },
    { name: "Curl cavo basso", group: "Bicipiti", focus: "Capo corto", equip: "Cavi", sets: 3, mode: "range", min: 8, max: 12, limb: "arm", rest: 60 },
    { name: "Hammer curl", group: "Bicipiti", focus: "Brachiale", equip: "Manubri", sets: 3, mode: "range", min: 8, max: 12, limb: "arm", rest: 60 },
    { name: "French press", group: "Tricipiti", focus: "Capo lungo", equip: "Bilanciere", sets: 3, mode: "range", min: 6, max: 10, limb: "bilateral", rest: 90 },
    { name: "Pushdown corda", group: "Tricipiti", focus: "Capo laterale", equip: "Cavi", sets: 3, mode: "range", min: 8, max: 12, limb: "bilateral", rest: 75 },
    { name: "Pushdown mono braccio", group: "Tricipiti", focus: "Capo mediale", equip: "Cavi", sets: 3, mode: "range", min: 10, max: 15, limb: "arm", rest: 60 },
    { name: "Circuito Addominali C", group: "Core", focus: "Crunch macchina, pallof press, ab wheel", equip: "Macchinario", sets: 3, mode: "range", min: 10, max: 15, limb: "bilateral", rest: 75 },

    { name: "Pressa gambe", group: "Gambe", focus: "Quadricipiti / glutei", equip: "Macchinario", sets: 4, mode: "range", min: 6, max: 10, limb: "bilateral", rest: 120 },
    { name: "RDL", group: "Gambe", focus: "Femorali", equip: "Bilanciere", sets: 3, mode: "range", min: 6, max: 10, limb: "bilateral", rest: 120 },
    { name: "Leg extension", group: "Gambe", focus: "Quadricipiti", equip: "Macchinario", sets: 3, mode: "range", min: 10, max: 12, limb: "leg", rest: 75 },
    { name: "Leg curl", group: "Gambe", focus: "Femorali", equip: "Macchinario", sets: 3, mode: "range", min: 8, max: 12, limb: "leg", rest: 75 },
    { name: "Calf raise polpacci", group: "Gambe", focus: "Polpacci", equip: "Macchinario", sets: 4, mode: "range", min: 10, max: 15, limb: "leg", rest: 60 },
    { name: "Circuito Addominali D", group: "Core", focus: "Cable crunch, flutter kicks, plank", equip: "Cavi", sets: 3, mode: "range", min: 10, max: 15, limb: "bilateral", rest: 75 }
  ];

  const existingMap = new Map(state.exercises.map((e) => [e.name.toLowerCase(), e]));
  const toCreate = specs.filter((s) => !existingMap.has(s.name.toLowerCase()));

  if (toCreate.length > 0) {
    await supabaseClient.from("workout_exercises").insert(
      toCreate.map((s) => ({
        user_id: uid,
        name: s.name,
        muscle_group: s.group,
        sub_focus: s.focus,
        equipment: s.equip,
        default_sets: s.sets,
        rep_mode: s.mode,
        rep_min: s.min,
        rep_max: s.max,
        limb_mode: s.limb,
        is_unilateral: s.limb !== "bilateral",
        default_rest_seconds: s.rest
      }))
    );
  }

  await loadAllData();
  const byName = new Map(state.exercises.map((e) => [e.name.toLowerCase(), e]));
  const specMap = new Map(specs.map((s) => [s.name.toLowerCase(), s]));

  const daysPlan = [
    {
      title: "Giorno 1 - Petto & Deltoidi",
      focus: "Tapis roulant + Petto + Deltoidi + Core A",
      list: ["Tapis roulant", "Panca piana", "Spinte panca inclinata 30°", "Croci ai cavi", "Alzate laterali", "Reverse pec deck", "Circuito Addominali A"]
    },
    {
      title: "Giorno 2 - Dorso & Spalle Post.",
      focus: "Tapis roulant + Seal Row presa larga + Core B",
      list: ["Tapis roulant", "Lat machine", "Seal Row presa larga", "Rematore singolo", "Pulldown braccia tese", "Reverse pec deck", "Circuito Addominali B"]
    },
    {
      title: "Giorno 3 - Braccia",
      focus: "Tapis roulant + 3 Bicipiti + 3 Tricipiti + Core C",
      list: ["Tapis roulant", "Curl bilanciere EZ", "Curl cavo basso", "Hammer curl", "French press", "Pushdown corda", "Pushdown mono braccio", "Circuito Addominali C"]
    },
    {
      title: "Giorno 4 - Gambe",
      focus: "Tapis roulant + Gambe + Core D",
      list: ["Tapis roulant", "Pressa gambe", "RDL", "Leg extension", "Leg curl", "Calf raise polpacci", "Circuito Addominali D"]
    }
  ];

  for (const d of daysPlan) {
    let dayRow = state.days.find((r) => r.title.toLowerCase() === d.title.toLowerCase());
    if (!dayRow) {
      const { data } = await supabaseClient.from("workout_days").insert({ user_id: uid, title: d.title, focus: d.focus }).select().single();
      dayRow = data;
    }
    if (!dayRow) continue;

    const already = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === dayRow.id);
    if (already.length === 0) {
      const itemsToInsert = d.list.map((n, idx) => {
        const ex = byName.get(n.toLowerCase());
        const sp = specMap.get(n.toLowerCase());
        if (!ex) return null;
        return {
          user_id: uid,
          day_id: dayRow.id,
          workout_day_id: dayRow.id,
          exercise_id: ex.id,
          target_sets: sp?.sets || 3,
          target_reps: sp?.mode === "single" ? `${sp.min}` : `${sp?.min || 8}-${sp?.max || 10}`,
          rep_mode: sp?.mode || "range",
          rep_min: sp?.min || 8,
          rep_max: sp?.max || 10,
          rest_seconds: sp?.rest ?? 90,
          sort_order: idx
        };
      }).filter(Boolean);

      if (itemsToInsert.length > 0) {
        await supabaseClient.from("workout_plan_items").insert(itemsToInsert);
      }
    }
  }

  await loadAllData();
  el("planStatus").textContent = "Scheda 4 giorni + core caricata!";
}

/* 5. STORICO */
function renderHistory() {
  const container = el("historyList");
  if (!container) return;
  const filterId = el("historyFilterSelect")?.value || "";
  const list = filterId ? state.logs.filter((l) => l.exercise_id === filterId) : state.logs;

  if (list.length === 0) {
    container.innerHTML = '<div class="muted">Nessuna serie registrata.</div>';
    return;
  }

  container.innerHTML = list.map((log) => {
    const ex = getExerciseById(log.exercise_id);
    const setLabel = Number(log.set_number) === 0 ? "W" : `Serie ${log.set_number}`;
    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(ex?.name || "Esercizio")}</strong>
          <div class="muted">${formatDateIT(log.log_date)} · ${escapeHtml(setLabel)}</div>
          <div>
            <span class="badge">${escapeHtml(log.weight_kg)} kg</span>
            <span class="badge badge-sec">${escapeHtml(log.reps)} reps</span>
            ${log.notes ? `<span class="badge">${escapeHtml(log.notes)}</span>` : ""}
          </div>
        </div>
        <button type="button" class="btn btn-danger" onclick="deleteLog('${escapeHtml(log.id)}')">Elimina</button>
      </div>
    `;
  }).join("");
}

async function deleteLog(id) {
  await supabaseClient.from("workout_logs").delete().eq("id", id).eq("user_id", state.user.id);
  await loadAllData();
}

function bindEvents() {
  syncLogoAssets();

  el("loginBtn")?.addEventListener("click", signIn);
  el("signupBtn")?.addEventListener("click", signUp);
  el("logoutBtn")?.addEventListener("click", signOut);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  el("calPrevBtn")?.addEventListener("click", () => {
    state.calMonth -= 1;
    if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
    renderDashboardCalendar();
  });
  el("calNextBtn")?.addEventListener("click", () => {
    state.calMonth += 1;
    if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
    renderDashboardCalendar();
  });
  el("calTodayBtn")?.addEventListener("click", () => {
    const now = new Date();
    state.calYear = now.getFullYear();
    state.calMonth = now.getMonth();
    renderDashboardCalendar();
  });

  el("saveDayBtn")?.addEventListener("click", saveSessionDay);
  el("cancelEditDayBtn")?.addEventListener("click", resetSessionForm);
  el("saveInlineSessionMetaBtn")?.addEventListener("click", saveInlineSessionMeta);
  el("confirmAddExToSessionBtn")?.addEventListener("click", addExerciseToInspectedSession);
  el("seedPlanBtn")?.addEventListener("click", seedDefaultWorkoutPlan);
  el("closeSessionDetailBtn")?.addEventListener("click", () => {
    state.inspectedDayId = null;
    state.sessionEditorMode = "view";
    renderSessionDetail();
  });

  el("finishSessionBtn")?.addEventListener("click", () => {
    state.activeSessionDayId = null;
    el("activeSessionTabBtn").classList.add("hidden");
    setActiveTab("dashboard");
  });
  el("sessionDateInput")?.addEventListener("change", () => renderActiveSessionPage());

  el("exRepModeSelect")?.addEventListener("change", updateRepInputsVisibility);
  el("addExerciseBtn")?.addEventListener("click", addExercise);
  el("historyFilterSelect")?.addEventListener("change", renderHistory);

  /* Eventi Modale Tipo di Set & Punto di domanda */
  el("closeSetTypeModalBtn")?.addEventListener("click", closeSetTypeModal);
  el("setTypeModal")?.addEventListener("click", (e) => {
    if (e.target === el("setTypeModal")) closeSetTypeModal();
  });

  document.querySelectorAll(".set-type-option").forEach((opt) => {
    opt.addEventListener("click", (e) => {
      if (e.target.classList.contains("help-q-btn")) return;
      applySetTypeSelection(opt.dataset.setType);
    });
  });

  document.querySelectorAll(".help-q-btn").forEach((qBtn) => {
    qBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const code = qBtn.dataset.helpType;
      const box = el("setTypeHelpBox");
      box.textContent = SET_TYPE_EXPLANATIONS[code] || "";
      box.classList.remove("hidden");
    });
  });

  updateRepInputsVisibility();

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    handleAuthSession(session);
  });

  supabaseClient.auth.getSession().then(({ data }) => {
    handleAuthSession(data?.session || null);
  });
}

document.addEventListener("DOMContentLoaded", bindEvents);
