const SUPABASE_URL = "https://fbuvknnpcqzusddjukgx.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZidXZrbm5wY3F6dXNkZGp1a2d4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTM4NzMsImV4cCI6MjExMTM4OTg3M30.S7Af5FCLLg_rE4Mu_X5KYyEAmAEZuq0OQC3z803lNHM";
const FOOD_APP_URL = "https://myfoodplanner.vercel.app";
const LOGO_TORO_URL = "./IMG_2986.jpeg";

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const state = {
  user: null,
  exercises: [],
  days: [],
  planItems: [],
  logs: [],
  selectedDayId: null,
  activeSessionDayId: null,
  activeTab: "dashboard",
  timerRemaining: 90,
  timerInterval: null,
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth()
};

const el = (id) => document.getElementById(id);

function syncLogoAssets() {
  if (el("authLogoImg")) el("authLogoImg").src = LOGO_TORO_URL;
  if (el("headerLogoImg")) el("headerLogoImg").src = LOGO_TORO_URL;
  if (el("favicon-link")) el("favicon-link").href = LOGO_TORO_URL;
  if (el("apple-icon-link")) el("apple-icon-link").href = LOGO_TORO_URL;
}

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

function formatSecondsMMSS(totalSec) {
  const safe = Math.max(0, parseInt(totalSec, 10) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function inferLimbMode(muscleGroup, explicitMode = "", isUnilateralFlag = false) {
  if (explicitMode === "arm" || explicitMode === "leg" || explicitMode === "bilateral") {
    return explicitMode;
  }
  if (!isUnilateralFlag) return "bilateral";
  if (muscleGroup === "Gambe") return "leg";
  if (["Bicipiti", "Tricipiti", "Deltoidi", "Petto", "Dorso"].includes(muscleGroup)) {
    return "arm";
  }
  return "arm";
}

function getLimbLabel(mode) {
  if (mode === "arm") return "Mono braccio";
  if (mode === "leg") return "Mono gamba";
  return "";
}

function formatRepSpec(mode, minReps, maxReps, fallbackText = "") {
  const minVal = parseInt(minReps, 10);
  const maxVal = parseInt(maxReps, 10);

  if (mode === "single") {
    if (!Number.isNaN(minVal) && minVal > 0) return `${minVal} reps`;
    if (fallbackText) return `${fallbackText} reps`;
    return "";
  }

  if (!Number.isNaN(minVal) && !Number.isNaN(maxVal)) {
    return `Range ${minVal}-${maxVal} reps`;
  }
  if (!Number.isNaN(minVal)) return `Min ${minVal} reps`;
  if (!Number.isNaN(maxVal)) return `Max ${maxVal} reps`;
  return fallbackText ? `${fallbackText} reps` : "";
}

function formatSheetInterval(mode, minReps, maxReps, fallbackText = "") {
  const minVal = parseInt(minReps, 10);
  const maxVal = parseInt(maxReps, 10);

  if (mode === "single") {
    if (!Number.isNaN(minVal) && minVal > 0) return `${minVal}`;
    if (fallbackText) return `${fallbackText}`;
    return "8-10";
  }

  if (!Number.isNaN(minVal) && !Number.isNaN(maxVal)) {
    return `${minVal}-${maxVal}`;
  }
  if (!Number.isNaN(minVal)) return `${minVal}`;
  if (!Number.isNaN(maxVal)) return `${maxVal}`;
  return fallbackText || "8-10";
}

function updateRepModeVisibility(prefix) {
  const modeSelect = el(`${prefix}RepModeSelect`);
  if (!modeSelect) return;
  const isSingle = modeSelect.value === "single";

  if (prefix === "ex") {
    el("exSingleRepsBox")?.classList.toggle("hidden", !isSingle);
    el("exRangeMinBox")?.classList.toggle("hidden", isSingle);
    el("exRangeMaxBox")?.classList.toggle("hidden", isSingle);
  } else if (prefix === "log") {
    el("logRangeMinBox")?.classList.toggle("hidden", isSingle);
    el("logRangeMaxBox")?.classList.toggle("hidden", isSingle);
  }
}

function applySuggestedLimbForGroup() {
  const group = el("exGroupInput")?.value || "";
  const limbSelect = el("exUnilateralSelect");
  if (!limbSelect) return;
  if (group === "Gambe") {
    limbSelect.value = "leg";
  } else if (["Bicipiti", "Tricipiti", "Deltoidi", "Petto", "Dorso"].includes(group)) {
    limbSelect.value = "arm";
  } else {
    limbSelect.value = "bilateral";
  }
}

function initLinks() {
  const foodLinks = [el("foodAppLink")].filter(Boolean);
  foodLinks.forEach((link) => {
    link.href = FOOD_APP_URL;
  });
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
  if (tabName === "log") {
    renderMiniCalendar();
    renderActiveSessionBanner();
    syncLogWithSelectedExercise(false);
  }
}

function renderTimerDisplay() {
  if (el("restTimerDisplay")) {
    el("restTimerDisplay").textContent = formatSecondsMMSS(state.timerRemaining);
  }
}

function startTimer(customSeconds = null) {
  if (typeof customSeconds === "number" && customSeconds > 0) {
    state.timerRemaining = customSeconds;
    if (el("restDurationInput")) el("restDurationInput").value = String(customSeconds);
  } else if (state.timerRemaining <= 0) {
    const inputSec = parseInt(el("restDurationInput")?.value, 10) || 90;
    state.timerRemaining = inputSec;
  }

  if (state.timerInterval) {
    clearInterval(state.timerInterval);
  }
  renderTimerDisplay();

  state.timerInterval = setInterval(() => {
    if (state.timerRemaining > 1) {
      state.timerRemaining -= 1;
      renderTimerDisplay();
    } else {
      state.timerRemaining = 0;
      renderTimerDisplay();
      clearInterval(state.timerInterval);
      state.timerInterval = null;
      if (el("logStatus")) {
        el("logStatus").textContent = "Recupero completato! Pronta la prossima serie.";
      }
    }
  }, 1000);
}

function pauseTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function resetTimer() {
  pauseTimer();
  const inputSec = parseInt(el("restDurationInput")?.value, 10) || 90;
  state.timerRemaining = inputSec;
  renderTimerDisplay();
}

async function handleAuthSession(session) {
  syncLogoAssets();
  state.user = session?.user ?? null;

  if (!state.user) {
    el("authWrapper").classList.remove("hidden");
    el("appSection").classList.add("hidden");
    el("logoutBtn").classList.add("hidden");
    el("userEmailLabel").textContent = "Gestione allenamenti";
    return;
  }

  el("authWrapper").classList.add("hidden");
  el("appSection").classList.remove("hidden");
  el("logoutBtn").classList.remove("hidden");
  el("userEmailLabel").textContent = state.user.email || "Utente connesso";
  el("authMessage").textContent = "";

  if (!el("logDateInput").value) {
    el("logDateInput").value = todayISO();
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
  if (error) {
    el("authMessage").textContent = error.message;
  }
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
    el("authMessage").style.color = "#14b8a6";
    el("authMessage").textContent = "Registrazione inviata. Controlla l'email se è richiesta la conferma.";
  }
}

async function signOut() {
  pauseTimer();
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

  if (exRes.error) console.error("Errore esercizi:", exRes.error);
  if (daysRes.error) console.error("Errore giorni:", daysRes.error);
  if (itemsRes.error) console.error("Errore item scheda:", itemsRes.error);
  if (logsRes.error) console.error("Errore log:", logsRes.error);

  state.exercises = exRes.data || [];
  state.days = daysRes.data || [];
  state.planItems = itemsRes.data || [];
  state.logs = logsRes.data || [];

  if (!state.selectedDayId && state.days.length > 0) {
    state.selectedDayId = state.days[0].id;
  } else if (state.selectedDayId && !state.days.some((d) => d.id === state.selectedDayId)) {
    state.selectedDayId = state.days[0]?.id || null;
  }

  renderAll();
}

function getExerciseById(id) {
  return state.exercises.find((e) => e.id === id) || null;
}

function renderAll() {
  renderDashboard();
  renderExerciseSelects();
  renderAssignDaySelect();
  renderExercisesList();
  renderPlanDays();
  renderSelectedDayPlan();
  renderMiniCalendar();
  renderActiveSessionBanner();
  renderHistory();
  updateRepModeVisibility("ex");
  updateRepModeVisibility("log");
  syncLogWithSelectedExercise(true);
  renderTimerDisplay();
}

function renderDashboard() {
  const today = todayISO();
  const todaySets = state.logs.filter((l) => String(l.log_date).slice(0, 10) === today).length;

  el("statTodaySets").textContent = String(todaySets);
  el("statDaysCount").textContent = String(state.days.length);
  el("statExercisesCount").textContent = String(state.exercises.length);

  const selectedDay = state.days.find((d) => d.id === state.selectedDayId);
  if (el("dashboardStartSessionBtn")) {
    el("dashboardStartSessionBtn").textContent = selectedDay
      ? `Avvia: ${selectedDay.title}`
      : "Avvia sessione";
  }

  const recent = state.logs.slice(0, 6);
  if (recent.length === 0) {
    el("dashboardRecentLogs").innerHTML = '<div class="muted">Nessuna serie registrata ancora.</div>';
    return;
  }

  el("dashboardRecentLogs").innerHTML = recent.map((log) => {
    const ex = getExerciseById(log.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    const limbMode = inferLimbMode(ex?.muscle_group, log.limb_mode || ex?.limb_mode, Boolean(log.is_unilateral || ex?.is_unilateral));
    const limbLabel = getLimbLabel(limbMode);
    const repMode = log.rep_mode || ((log.rep_min && log.rep_max) ? "range" : "single");
    const repLabel = formatRepSpec(repMode, log.rep_min ?? ex?.rep_min, log.rep_max ?? ex?.rep_max);

    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div class="muted">${formatDateIT(log.log_date)} · Serie #${escapeHtml(log.set_number)}</div>
          <div>
            <span class="badge">${escapeHtml(log.weight_kg)} kg</span>
            <span class="badge">${escapeHtml(log.reps)} reps</span>
            ${limbLabel ? `<span class="badge badge-red">${escapeHtml(limbLabel)}</span>` : ""}
            ${repLabel ? `<span class="badge">${escapeHtml(repLabel)}</span>` : ""}
            ${log.notes ? `<span class="badge">${escapeHtml(log.notes)}</span>` : ""}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

function renderExerciseSelects() {
  const optionsHtml = state.exercises.length === 0
    ? '<option value="">Aggiungi prima un esercizio</option>'
    : state.exercises.map((ex) => {
        const limbMode = inferLimbMode(ex.muscle_group, ex.limb_mode, Boolean(ex.is_unilateral));
        const limbLabel = getLimbLabel(limbMode);
        const extra = [ex.sub_focus, limbLabel].filter(Boolean).join(" · ");
        return `<option value="${escapeHtml(ex.id)}">${escapeHtml(ex.name)}${extra ? ` (${escapeHtml(extra)})` : ""}</option>`;
      }).join("");

  const prevLogVal = el("logExerciseSelect").value;
  const prevHistVal = el("historyFilterSelect").value;

  el("logExerciseSelect").innerHTML = optionsHtml;
  el("historyFilterSelect").innerHTML = '<option value="">Tutti gli esercizi</option>' + optionsHtml;

  if (prevLogVal && state.exercises.some((e) => e.id === prevLogVal)) {
    el("logExerciseSelect").value = prevLogVal;
  }
  if (prevHistVal && state.exercises.some((e) => e.id === prevHistVal)) {
    el("historyFilterSelect").value = prevHistVal;
  }
}

function renderAssignDaySelect() {
  const select = el("exAssignDaySelect");
  if (!select) return;
  const prevVal = select.value;
  const dayOptions = state.days.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.title)}</option>`).join("");
  select.innerHTML = '<option value="">Solo nel catalogo (nessuna scheda)</option>' + dayOptions;
  if (prevVal && state.days.some((d) => d.id === prevVal)) {
    select.value = prevVal;
  }
}

function renderExercisesList() {
  if (state.exercises.length === 0) {
    el("exercisesList").innerHTML = '<div class="muted">Nessun esercizio a catalogo. Aggiungine uno qui sopra o carica la scheda predefinita.</div>';
    return;
  }

  el("exercisesList").innerHTML = state.exercises.map((ex) => {
    const limbMode = inferLimbMode(ex.muscle_group, ex.limb_mode, Boolean(ex.is_unilateral));
    const limbLabel = getLimbLabel(limbMode);
    const repMode = ex.rep_mode || ((ex.rep_min && ex.rep_max) ? "range" : "single");
    const repLabel = formatRepSpec(repMode, ex.rep_min, ex.rep_max);
    const setsLabel = ex.default_sets ? `${ex.default_sets} serie` : "";
    const restLabel = ex.default_rest_seconds ? `rec ${ex.default_rest_seconds}s` : "";

    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(ex.name)}</strong>
          <div>
            ${ex.muscle_group ? `<span class="badge">${escapeHtml(ex.muscle_group)}</span>` : ""}
            ${limbLabel ? `<span class="badge badge-red">${escapeHtml(limbLabel)}</span>` : ""}
            ${repLabel ? `<span class="badge">${escapeHtml(repLabel)}</span>` : ""}
            ${setsLabel ? `<span class="badge">${escapeHtml(setsLabel)}</span>` : ""}
            ${restLabel ? `<span class="badge">${escapeHtml(restLabel)}</span>` : ""}
            ${ex.sub_focus ? `<span class="badge">${escapeHtml(ex.sub_focus)}</span>` : ""}
            ${ex.equipment ? `<span class="badge">${escapeHtml(ex.equipment)}</span>` : ""}
          </div>
          ${ex.notes ? `<div class="muted" style="margin-top: 6px;">${escapeHtml(ex.notes)}</div>` : ""}
        </div>
        <button class="btn btn-danger" onclick="deleteExercise('${escapeHtml(ex.id)}')">Elimina</button>
      </div>
    `;
  }).join("");
}

async function addExercise(forceAssign = false) {
  el("exStatus").textContent = "";
  const name = el("exNameInput").value.trim();
  const muscle_group = el("exGroupInput").value;
  const sub_focus = el("exSubFocusInput").value.trim();
  const equipment = el("exEquipInput").value.trim();
  const default_sets = parseInt(el("exDefaultSetsInput").value, 10) || 3;
  const default_rest_seconds = parseInt(el("exDefaultRestInput").value, 10) || 90;
  const rep_mode = el("exRepModeSelect").value || "range";
  const singleRepVal = parseInt(el("exSingleRepsInput").value, 10) || 8;
  const rep_min = rep_mode === "single" ? singleRepVal : (parseInt(el("exRepMinInput").value, 10) || 8);
  const rep_max = rep_mode === "single" ? singleRepVal : (parseInt(el("exRepMaxInput").value, 10) || 10);
  const limb_mode = el("exUnilateralSelect").value || "bilateral";
  const is_unilateral = limb_mode !== "bilateral";
  const notes = el("exNotesInput").value.trim();
  const targetDayId = el("exAssignDaySelect")?.value || "";

  if (!name) {
    el("exStatus").textContent = "Inserisci il nome dell'esercizio.";
    return;
  }

  if (forceAssign && !targetDayId) {
    if (state.days.length === 0) {
      el("exStatus").textContent = "Crea prima una sessione in Scheda / Giorni per poterla selezionare.";
      return;
    }
    el("exStatus").textContent = "Seleziona prima la scheda nel menu 'Inserisci anche in una scheda'.";
    return;
  }

  const fullPayload = {
    user_id: state.user.id,
    name,
    muscle_group,
    sub_focus: sub_focus || "",
    equipment: equipment || "",
    default_sets,
    default_rest_seconds,
    rep_mode,
    rep_min,
    rep_max,
    limb_mode,
    is_unilateral,
    notes: notes || ""
  };

  let { data: createdEx, error } = await supabaseClient
    .from("workout_exercises")
    .insert(fullPayload)
    .select()
    .single();

  if (error) {
    const fallbackRes = await supabaseClient
      .from("workout_exercises")
      .insert({
        user_id: state.user.id,
        name,
        muscle_group,
        sub_focus: sub_focus || "",
        equipment: equipment || "",
        notes: notes || ""
      })
      .select()
      .single();
    createdEx = fallbackRes.data;
    error = fallbackRes.error;
  }

  if (error) {
    el("exStatus").textContent = `Errore: ${error.message}`;
    return;
  }

  let assignedMsg = "";
  if (targetDayId && createdEx?.id) {
    const currentItems = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === targetDayId);
    const target_reps = rep_mode === "single" ? `${rep_min}` : `${rep_min}-${rep_max}`;
    const itemPayload = {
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
      sort_order: currentItems.length
    };

    let { error: itemErr } = await supabaseClient.from("workout_plan_items").insert(itemPayload);
    if (itemErr) {
      const fbItem = await supabaseClient.from("workout_plan_items").insert({
        user_id: state.user.id,
        day_id: targetDayId,
        workout_day_id: targetDayId,
        exercise_id: createdEx.id,
        target_sets: default_sets,
        target_reps,
        rest_seconds: default_rest_seconds,
        sort_order: currentItems.length
      });
      itemErr = fbItem.error;
    }

    if (itemErr) {
      assignedMsg = ` (salvato a catalogo, ma errore assegnazione scheda: ${itemErr.message})`;
    } else {
      const dayObj = state.days.find((d) => d.id === targetDayId);
      assignedMsg = dayObj ? ` e aggiunto a "${dayObj.title}"` : " e aggiunto alla scheda";
    }
  }

  el("exNameInput").value = "";
  el("exSubFocusInput").value = "";
  el("exEquipInput").value = "";
  el("exNotesInput").value = "";
  el("exStatus").textContent = `Esercizio salvato${assignedMsg}!`;
  await loadAllData();
}

async function deleteExercise(id) {
  const { error } = await supabaseClient.from("workout_exercises").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore eliminazione: ${error.message}`);
    return;
  }
  await loadAllData();
}

function renderPlanDays() {
  if (state.days.length === 0) {
    el("dayPills").innerHTML = '<div class="muted">Nessuna sessione creata ancora.</div>';
    el("selectedDayEditor").classList.add("hidden");
    return;
  }

  el("dayPills").innerHTML = state.days.map((day) => {
    const active = day.id === state.selectedDayId ? "active" : "";
    return `<button class="pill ${active}" onclick="selectDay('${escapeHtml(day.id)}')">${escapeHtml(day.title)}</button>`;
  }).join("");

  el("selectedDayEditor").classList.remove("hidden");
}

function selectDay(dayId) {
  state.selectedDayId = dayId;
  renderPlanDays();
  renderSelectedDayPlan();
  renderDashboard();
}

function startWorkoutSession(dayId = null) {
  const targetId = dayId || state.selectedDayId || state.days[0]?.id || null;
  if (!targetId) {
    alert("Crea o carica prima una sessione nella scheda.");
    return;
  }

  state.selectedDayId = targetId;
  state.activeSessionDayId = targetId;

  const today = todayISO();
  el("logDateInput").value = today;
  state.calYear = new Date().getFullYear();
  state.calMonth = new Date().getMonth();

  const items = state.planItems.filter((item) => (item.day_id || item.workout_day_id) === targetId);
  if (items.length > 0) {
    const firstPending = items.find((item) => {
      const doneToday = state.logs.filter(
        (l) => l.exercise_id === item.exercise_id && String(l.log_date).slice(0, 10) === today
      ).length;
      return doneToday < (item.target_sets || 1);
    }) || items[0];

    if (firstPending && el("logExerciseSelect")) {
      el("logExerciseSelect").value = firstPending.exercise_id;
    }
  }

  setActiveTab("log");
  syncLogWithSelectedExercise(true);
  el("logStatus").textContent = "Sessione avviata! Seleziona o registra la serie.";
}

async function addDay() {
  el("planStatus").textContent = "";
  const title = el("dayTitleInput").value.trim();
  const focus = el("dayFocusInput").value.trim();

  if (!title) {
    el("planStatus").textContent = "Inserisci il nome della sessione.";
    return;
  }

  const { data, error } = await supabaseClient
    .from("workout_days")
    .insert({
      user_id: state.user.id,
      title,
      focus: focus || ""
    })
    .select()
    .single();

  if (error) {
    el("planStatus").textContent = `Errore: ${error.message}`;
    return;
  }

  el("dayTitleInput").value = "";
  el("dayFocusInput").value = "";
  el("planStatus").textContent = "Sessione aggiunta.";
  if (data?.id) state.selectedDayId = data.id;
  await loadAllData();
}

async function seedDefaultWorkoutPlan() {
  if (!state.user) return;
  const uid = state.user.id;
  if (el("planStatus")) el("planStatus").textContent = "Inserimento scheda completa in corso...";

  const exercisesSpec = [
    { name: "Tapis roulant", muscle_group: "Core", sub_focus: "Riscaldamento · pendenza cons. 6%", equipment: "Tapis roulant", sets: 1, rep_mode: "single", rep_min: 10, rep_max: 10, rest: 0, limb_mode: "bilateral", extraNote: "10 min, pendenza cons. 6% (regolabile)" },
    { name: "Panca piana o manubri", muscle_group: "Petto", sub_focus: "Petto generale", equipment: "Bilanciere / Manubri", sets: 4, rep_mode: "range", rep_min: 6, rep_max: 8, rest: 120, limb_mode: "bilateral", extraNote: "Controllo eccentrica" },
    { name: "Spinte su panca inclinata 30°", muscle_group: "Petto", sub_focus: "Petto alto", equipment: "Manubri / Panca", sets: 3, rep_mode: "range", rep_min: 8, rep_max: 10, rest: 90, limb_mode: "bilateral", extraNote: "" },
    { name: "Croci ai cavi o pectoral machine", muscle_group: "Petto", sub_focus: "Adduzione / allungamento", equipment: "Cavi / Macchina", sets: 3, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 60, limb_mode: "bilateral", extraNote: "" },
    { name: "Alzate laterali", muscle_group: "Deltoidi", sub_focus: "Deltoide laterale", equipment: "Manubri / Cavi", sets: 4, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 60, limb_mode: "arm", extraNote: "" },
    { name: "Alzate posteriori / reverse pec deck o face pull", muscle_group: "Deltoidi", sub_focus: "Deltoide posteriore", equipment: "Macchina / Cavi", sets: 3, rep_mode: "range", rep_min: 12, rep_max: 15, rest: 60, limb_mode: "bilateral", extraNote: "" },
    { name: "Circuito Addominali A", muscle_group: "Core", sub_focus: "Crunch cavi, leg raise, russian twist, plank", equipment: "Circuito 3 giri", sets: 3, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 75, limb_mode: "bilateral", extraNote: "3 giri senza pausa tra gli esercizi, rec 60-75s tra i giri" },

    { name: "Lat machine o trazioni", muscle_group: "Dorso", sub_focus: "Ampiezza dorsale", equipment: "Lat / Sbarra", sets: 4, rep_mode: "range", rep_min: 6, rep_max: 10, rest: 120, limb_mode: "bilateral", extraNote: "" },
    { name: "Seal Row (presa larga)", muscle_group: "Dorso", sub_focus: "Presa larga poco oltre le spalle", equipment: "Panca Seal / Bilanciere", sets: 4, rep_mode: "range", rep_min: 6, rep_max: 10, rest: 120, limb_mode: "bilateral", extraNote: "Presa larga, poco oltre le spalle" },
    { name: "Rematore singolo manubrio o cavo basso", muscle_group: "Dorso", sub_focus: "Spessore unilaterale", equipment: "Manubrio / Cavo", sets: 3, rep_mode: "range", rep_min: 8, rep_max: 12, rest: 75, limb_mode: "arm", extraNote: "" },
    { name: "Pulldown a braccia tese ai cavi", muscle_group: "Dorso", sub_focus: "Gran dorsale", equipment: "Cavi", sets: 3, rep_mode: "range", rep_min: 12, rep_max: 15, rest: 60, limb_mode: "bilateral", extraNote: "" },
    { name: "Circuito Addominali B", muscle_group: "Core", sub_focus: "Crunch inverso, side plank, flessioni laterali, dead bug", equipment: "Circuito 3 giri", sets: 3, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 75, limb_mode: "bilateral", extraNote: "3 giri senza pausa tra gli esercizi, rec 60-75s tra i giri" },

    { name: "Curl bilanciere EZ o panca inclinata", muscle_group: "Bicipiti", sub_focus: "Capo lungo", equipment: "Bilanciere EZ / Manubri", sets: 3, rep_mode: "range", rep_min: 6, rep_max: 10, rest: 90, limb_mode: "bilateral", extraNote: "" },
    { name: "Curl concentrato o ai cavi bassi", muscle_group: "Bicipiti", sub_focus: "Capo corto / picco", equipment: "Manubrio / Cavo", sets: 3, rep_mode: "range", rep_min: 8, rep_max: 12, rest: 60, limb_mode: "arm", extraNote: "" },
    { name: "Hammer curl", muscle_group: "Bicipiti", sub_focus: "Brachiale", equipment: "Manubri / Corda", sets: 3, rep_mode: "range", rep_min: 8, rep_max: 12, rest: 60, limb_mode: "arm", extraNote: "" },
    { name: "French press / estensioni dietro la testa", muscle_group: "Tricipiti", sub_focus: "Capo lungo", equipment: "Bilanciere / Manubrio / Cavo", sets: 3, rep_mode: "range", rep_min: 6, rep_max: 10, rest: 90, limb_mode: "bilateral", extraNote: "" },
    { name: "Pushdown barra o corda ai cavi", muscle_group: "Tricipiti", sub_focus: "Capo laterale", equipment: "Cavi", sets: 3, rep_mode: "range", rep_min: 8, rep_max: 12, rest: 75, limb_mode: "bilateral", extraNote: "" },
    { name: "Pushdown presa inversa o mono braccio cavo", muscle_group: "Tricipiti", sub_focus: "Capo mediale", equipment: "Cavi", sets: 3, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 60, limb_mode: "arm", extraNote: "" },
    { name: "Circuito Addominali C", muscle_group: "Core", sub_focus: "Crunch macchina, sit-up, pallof press, ab wheel", equipment: "Circuito 3 giri", sets: 3, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 75, limb_mode: "bilateral", extraNote: "3 giri senza pausa tra gli esercizi, rec 60-75s tra i giri" },

    { name: "Pressa gambe", muscle_group: "Gambe", sub_focus: "Quadricipiti / glutei", equipment: "Pressa", sets: 4, rep_mode: "range", rep_min: 6, rep_max: 10, rest: 120, limb_mode: "bilateral", extraNote: "" },
    { name: "RDL (Romanian deadlift)", muscle_group: "Gambe", sub_focus: "Femorali / catena posteriore", equipment: "Bilanciere / Manubri", sets: 3, rep_mode: "range", rep_min: 6, rep_max: 10, rest: 120, limb_mode: "bilateral", extraNote: "" },
    { name: "Leg extension", muscle_group: "Gambe", sub_focus: "Isolamento quadricipiti", equipment: "Macchina Leg Extension", sets: 3, rep_mode: "range", rep_min: 10, rep_max: 12, rest: 75, limb_mode: "leg", extraNote: "" },
    { name: "Leg curl sdraiato o seduto", muscle_group: "Gambe", sub_focus: "Isolamento femorali", equipment: "Macchina Leg Curl", sets: 3, rep_mode: "range", rep_min: 8, rep_max: 12, rest: 75, limb_mode: "leg", extraNote: "" },
    { name: "Polpacci (Calf raise)", muscle_group: "Gambe", sub_focus: "Gastrocnemio / soleo", equipment: "Macchina / Pressa", sets: 4, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 60, limb_mode: "leg", extraNote: "" },
    { name: "Circuito Addominali D", muscle_group: "Core", sub_focus: "Cable crunch, flutter kicks, bicycle crunch, RKC plank", equipment: "Circuito 3 giri", sets: 3, rep_mode: "range", rep_min: 10, rep_max: 15, rest: 75, limb_mode: "bilateral", extraNote: "3 giri senza pausa tra gli esercizi, rec 60-75s tra i giri" }
  ];

  const existingByName = new Map(state.exercises.map((e) => [e.name.toLowerCase(), e]));
  const missingEx = exercisesSpec.filter((e) => !existingByName.has(e.name.toLowerCase()));

  if (missingEx.length > 0) {
    const rowsToInsert = missingEx.map((e) => ({
      user_id: uid,
      name: e.name,
      muscle_group: e.muscle_group,
      sub_focus: e.sub_focus || "",
      equipment: e.equipment || "",
      default_sets: e.sets,
      default_rest_seconds: e.rest,
      rep_mode: e.rep_mode,
      rep_min: e.rep_min,
      rep_max: e.rep_max,
      limb_mode: e.limb_mode,
      is_unilateral: e.limb_mode !== "bilateral",
      notes: e.extraNote || ""
    }));

    const { error: exErr } = await supabaseClient
      .from("workout_exercises")
      .insert(rowsToInsert);

    if (exErr) {
      if (el("planStatus")) el("planStatus").textContent = `Errore esercizi: ${exErr.message}`;
      return;
    }
  }

  const daysSpec = [
    {
      title: "Giorno 1 - Petto & Deltoidi",
      focus: "Tapis roulant 10m @ 6% + 3 petto + deltoidi + Circuito Core A",
      items: [
        "Tapis roulant",
        "Panca piana o manubri",
        "Spinte su panca inclinata 30°",
        "Croci ai cavi o pectoral machine",
        "Alzate laterali",
        "Alzate posteriori / reverse pec deck o face pull",
        "Circuito Addominali A"
      ]
    },
    {
      title: "Giorno 2 - Dorso & Spalle Posteriori",
      focus: "Tapis roulant 10m @ 6% + Seal row presa larga + Circuito Core B",
      items: [
        "Tapis roulant",
        "Lat machine o trazioni",
        "Seal Row (presa larga)",
        "Rematore singolo manubrio o cavo basso",
        "Pulldown a braccia tese ai cavi",
        "Alzate posteriori / reverse pec deck o face pull",
        "Circuito Addominali B"
      ]
    },
    {
      title: "Giorno 3 - Braccia (3 Bicipiti + 3 Tricipiti)",
      focus: "Tapis roulant 10m @ 6% + 3 bicipiti + 3 tricipiti + Circuito Core C",
      items: [
        "Tapis roulant",
        "Curl bilanciere EZ o panca inclinata",
        "Curl concentrato o ai cavi bassi",
        "Hammer curl",
        "French press / estensioni dietro la testa",
        "Pushdown barra o corda ai cavi",
        "Pushdown presa inversa o mono braccio cavo",
        "Circuito Addominali C"
      ]
    },
    {
      title: "Giorno 4 - Gambe",
      focus: "Tapis roulant 10m @ 6% + Pressa, RDL, Leg ext, Leg curl, Polpacci + Circuito Core D",
      items: [
        "Tapis roulant",
        "Pressa gambe",
        "RDL (Romanian deadlift)",
        "Leg extension",
        "Leg curl sdraiato o seduto",
        "Polpacci (Calf raise)",
        "Circuito Addominali D"
      ]
    }
  ];

  await loadAllData();
  const allExByName = new Map(state.exercises.map((e) => [e.name.toLowerCase(), e]));
  const specByName = new Map(exercisesSpec.map((e) => [e.name.toLowerCase(), e]));

  for (const d of daysSpec) {
    let dayRow = state.days.find((row) => row.title.toLowerCase() === d.title.toLowerCase());
    if (!dayRow) {
      const { data: createdDay, error: dayErr } = await supabaseClient
        .from("workout_days")
        .insert({ user_id: uid, title: d.title, focus: d.focus })
        .select()
        .single();
      if (dayErr) {
        if (el("planStatus")) el("planStatus").textContent = `Errore giorno: ${dayErr.message}`;
        return;
      }
      dayRow = createdDay;
    }

    const existingItems = state.planItems.filter((i) => (i.day_id || i.workout_day_id) === dayRow.id);
    if (existingItems.length === 0) {
      const rowsToInsert = d.items
        .map((exName, idx) => {
          const ex = allExByName.get(exName.toLowerCase());
          const sp = specByName.get(exName.toLowerCase());
          if (!ex) return null;
          const target_reps = sp?.rep_mode === "single" ? `${sp.rep_min}` : `${sp?.rep_min || 8}-${sp?.rep_max || 10}`;
          return {
            user_id: uid,
            day_id: dayRow.id,
            workout_day_id: dayRow.id,
            exercise_id: ex.id,
            target_sets: sp?.sets || 3,
            target_reps,
            rep_mode: sp?.rep_mode || "range",
            rep_min: sp?.rep_min || 8,
            rep_max: sp?.rep_max || 10,
            rest_seconds: sp?.rest ?? 90,
            sort_order: idx
          };
        })
        .filter(Boolean);

      if (rowsToInsert.length > 0) {
        const { error: itemErr } = await supabaseClient.from("workout_plan_items").insert(rowsToInsert);
        if (itemErr) {
          if (el("planStatus")) el("planStatus").textContent = `Errore voci scheda: ${itemErr.message}`;
          return;
        }
      }
    }
  }

  await loadAllData();
  if (el("planStatus")) el("planStatus").textContent = "Scheda 4 giorni + circuiti addominali caricata!";
}

function renderSelectedDayPlan() {
  const day = state.days.find((d) => d.id === state.selectedDayId);
  if (!day) {
    el("selectedDayEditor").classList.add("hidden");
    return;
  }

  el("selectedDayEditor").classList.remove("hidden");
  el("selectedDayTitle").textContent = day.focus ? `${day.title} — ${day.focus}` : day.title;

  const items = state.planItems.filter((item) => (item.day_id || item.workout_day_id) === day.id);
  if (items.length === 0) {
    el("planItemsList").innerHTML = '<div class="muted">Nessun esercizio assegnato a questa sessione. Puoi aggiungerne uno dalla scheda Esercizi.</div>';
    return;
  }

  el("planItemsList").innerHTML = items.map((item) => {
    const ex = getExerciseById(item.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    const limbMode = inferLimbMode(ex?.muscle_group, ex?.limb_mode, Boolean(ex?.is_unilateral));
    const limbLabel = getLimbLabel(limbMode);
    const repMode = item.rep_mode || ((item.rep_min && item.rep_max) ? "range" : "single");
    const repLabel = formatRepSpec(repMode, item.rep_min ?? ex?.rep_min, item.rep_max ?? ex?.rep_max, item.target_reps);

    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div>
            <span class="badge">${escapeHtml(item.target_sets)} serie</span>
            ${repLabel ? `<span class="badge badge-red">${escapeHtml(repLabel)}</span>` : ""}
            ${item.rest_seconds != null ? `<span class="badge">rec ${escapeHtml(item.rest_seconds)}s</span>` : ""}
            ${limbLabel ? `<span class="badge">${escapeHtml(limbLabel)}</span>` : ""}
          </div>
          ${ex?.notes ? `<div class="muted" style="margin-top: 4px;">${escapeHtml(ex.notes)}</div>` : ""}
        </div>
        <button class="btn btn-danger" onclick="deletePlanItem('${escapeHtml(item.id)}')">Rimuovi</button>
      </div>
    `;
  }).join("");
}

async function deletePlanItem(id) {
  const { error } = await supabaseClient.from("workout_plan_items").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore rimozione: ${error.message}`);
    return;
  }
  await loadAllData();
}

/* Tabella Serie Esercizio: SERIE | KG | INTERVALLO DI RIPETIZIONI */
function renderExerciseSetsSheet(ex, planMatch, exLogs, activeDate, repMode, repMin, repMax, targetSets) {
  const bodyEl = el("exerciseSetsSheetBody");
  if (!bodyEl) return;

  const intervalText = formatSheetInterval(repMode, repMin, repMax, planMatch?.target_reps);
  const warmupInterval = repMode === "single" ? `${repMin || 8}` : `${repMin || 8}`;
  const currentSetNum = parseInt(el("logSetInput")?.value, 10);

  const dateLogs = exLogs.filter((l) => String(l.log_date).slice(0, 10) === activeDate);
  const logBySet = new Map();
  dateLogs.forEach((l) => {
    const sNum = Number(l.set_number);
    if (!logBySet.has(sNum)) logBySet.set(sNum, l);
  });

  const rows = [
    { setNum: 0, label: "W", isWarmup: true, interval: warmupInterval }
  ];

  for (let s = 1; s <= targetSets; s += 1) {
    rows.push({ setNum: s, label: String(s), isWarmup: false, interval: intervalText });
  }

  bodyEl.innerHTML = rows.map((r) => {
    const logged = logBySet.get(r.setNum);
    const kgDisplay = logged != null && logged.weight_kg !== "" && logged.weight_kg != null
      ? `${escapeHtml(logged.weight_kg)}`
      : "-";
    const isActive = currentSetNum === r.setNum;
    const isLogged = logged != null;

    const rowClasses = [
      "sets-sheet-row",
      isActive ? "active-row" : "",
      isLogged ? "logged-row" : ""
    ].filter(Boolean).join(" ");

    const serieClasses = ["sheet-serie", r.isWarmup ? "warmup" : ""].filter(Boolean).join(" ");

    return `
      <div class="${rowClasses}" onclick="selectSheetRow(${r.setNum})">
        <span class="${serieClasses}">${escapeHtml(r.label)}</span>
        <span class="sheet-kg">${kgDisplay}</span>
        <span class="sheet-reps">${escapeHtml(r.interval)}</span>
      </div>
    `;
  }).join("");
}

function selectSheetRow(setNum) {
  if (el("logSetInput")) {
    el("logSetInput").value = String(setNum);
  }
  const exId = el("logExerciseSelect")?.value;
  const activeDate = el("logDateInput")?.value || todayISO();
  const match = state.logs.find(
    (l) => l.exercise_id === exId && String(l.log_date).slice(0, 10) === activeDate && Number(l.set_number) === Number(setNum)
  );
  if (match && el("logWeightInput") && match.weight_kg != null) {
    el("logWeightInput").value = String(match.weight_kg);
  }
  if (match && el("logRepsInput") && match.reps != null) {
    el("logRepsInput").value = String(match.reps);
  }
  syncLogWithSelectedExercise(false);
}

/* Mini Calendario Mensile in Log Allenamento */
function renderMiniCalendar() {
  const grid = el("miniCalGrid");
  const label = el("miniCalMonthLabel");
  if (!grid || !label) return;

  const year = state.calYear;
  const month = state.calMonth;
  const monthFormatter = new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" });
  label.textContent = monthFormatter.format(new Date(year, month, 1));

  const trainedDatesSet = new Set(
    state.logs.map((l) => String(l.log_date || "").slice(0, 10)).filter(Boolean)
  );
  const selectedISO = el("logDateInput")?.value || todayISO();
  const todayStr = todayISO();

  const firstDay = new Date(year, month, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let cellsHtml = "";
  for (let i = 0; i < startWeekday; i += 1) {
    cellsHtml += '<div class="cal-cell empty"></div>';
  }

  for (let dayNum = 1; dayNum <= daysInMonth; dayNum += 1) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    const isTrained = trainedDatesSet.has(iso);
    const isSelected = iso === selectedISO;
    const isToday = iso === todayStr;

    const classes = [
      "cal-cell",
      isTrained ? "trained" : "",
      isSelected ? "selected" : "",
      isToday ? "today" : ""
    ].filter(Boolean).join(" ");

    cellsHtml += `<button type="button" class="${classes}" onclick="selectCalendarDate('${iso}')">${dayNum}</button>`;
  }

  grid.innerHTML = cellsHtml;
}

function selectCalendarDate(iso) {
  if (el("logDateInput")) {
    el("logDateInput").value = iso;
  }
  renderMiniCalendar();
  renderActiveSessionBanner();
  syncLogWithSelectedExercise(false);
}

function changeCalendarMonth(delta) {
  state.calMonth += delta;
  if (state.calMonth < 0) {
    state.calMonth = 11;
    state.calYear -= 1;
  } else if (state.calMonth > 11) {
    state.calMonth = 0;
    state.calYear += 1;
  }
  renderMiniCalendar();
}

function jumpCalendarToToday() {
  const now = new Date();
  state.calYear = now.getFullYear();
  state.calMonth = now.getMonth();
  selectCalendarDate(todayISO());
}

/* Banner sessione attiva in Log Allenamento */
function renderActiveSessionBanner() {
  const banner = el("activeSessionBanner");
  const queueEl = el("activeSessionQueue");
  const titleEl = el("activeSessionTitle");
  if (!banner || !queueEl || !titleEl) return;

  if (!state.activeSessionDayId) {
    banner.classList.add("hidden");
    return;
  }

  const day = state.days.find((d) => d.id === state.activeSessionDayId);
  if (!day) {
    banner.classList.add("hidden");
    return;
  }

  banner.classList.remove("hidden");
  titleEl.textContent = day.title;

  const activeDate = el("logDateInput")?.value || todayISO();
  const currentExId = el("logExerciseSelect")?.value || "";
  const items = state.planItems.filter((item) => (item.day_id || item.workout_day_id) === day.id);

  if (items.length === 0) {
    queueEl.innerHTML = '<div class="muted">Nessun esercizio in questa sessione.</div>';
    return;
  }

  queueEl.innerHTML = items.map((item) => {
    const ex = getExerciseById(item.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    const targetSets = item.target_sets || ex?.default_sets || 3;
    const doneSets = state.logs.filter(
      (l) => l.exercise_id === item.exercise_id && String(l.log_date).slice(0, 10) === activeDate
    ).length;

    const isSelected = item.exercise_id === currentExId;
    const isDone = doneSets >= targetSets;
    const cls = ["queue-item", isSelected ? "active" : "", isDone ? "done" : ""].filter(Boolean).join(" ");

    return `
      <div class="${cls}" onclick="pickSessionExercise('${escapeHtml(item.exercise_id)}')">
        <span><strong>${escapeHtml(exName)}</strong></span>
        <span class="badge ${isDone ? "" : "badge-red"}" style="margin-top: 0;">${doneSets} / ${targetSets} serie</span>
      </div>
    `;
  }).join("");
}

function pickSessionExercise(exerciseId) {
  if (!el("logExerciseSelect")) return;
  el("logExerciseSelect").value = exerciseId;
  const activeDate = el("logDateInput")?.value || todayISO();
  const doneToday = state.logs.filter(
    (l) => l.exercise_id === exerciseId && String(l.log_date).slice(0, 10) === activeDate
  ).length;
  if (el("logSetInput")) {
    el("logSetInput").value = String(doneToday + 1);
  }
  renderActiveSessionBanner();
  syncLogWithSelectedExercise(true);
}

function syncLogWithSelectedExercise(applyDefaults = false) {
  const exId = el("logExerciseSelect")?.value;
  const activeDate = el("logDateInput")?.value || todayISO();

  if (!exId) {
    el("lastExerciseHint").textContent = "Nessun esercizio selezionato.";
    el("previousSetsList").innerHTML = "";
    el("timerSetsProgress").textContent = "Serie 0 / 0";
    if (el("exerciseSetsSheetBody")) el("exerciseSetsSheetBody").innerHTML = "";
    return;
  }

  const ex = getExerciseById(exId);
  const planMatch =
    state.planItems.find((item) => (item.day_id || item.workout_day_id) === state.activeSessionDayId && item.exercise_id === exId) ||
    state.planItems.find((item) => item.exercise_id === exId);

  const targetSets = planMatch?.target_sets || ex?.default_sets || 3;
  const restSec = planMatch?.rest_seconds ?? ex?.default_rest_seconds ?? 90;
  const repMode = planMatch?.rep_mode || ex?.rep_mode || ((planMatch?.rep_min && planMatch?.rep_max) ? "range" : "single");
  const repMin = planMatch?.rep_min ?? ex?.rep_min ?? 8;
  const repMax = planMatch?.rep_max ?? ex?.rep_max ?? 10;
  const limbMode = inferLimbMode(ex?.muscle_group, ex?.limb_mode, Boolean(ex?.is_unilateral));

  if (applyDefaults) {
    if (el("logTargetSetsInput")) el("logTargetSetsInput").value = String(targetSets);
    if (el("logRepModeSelect")) el("logRepModeSelect").value = repMode;
    if (el("logRepRangeMinInput")) el("logRepRangeMinInput").value = String(repMin);
    if (el("logRepRangeMaxInput")) el("logRepRangeMaxInput").value = String(repMax);
    if (el("logUnilateralSelect")) el("logUnilateralSelect").value = limbMode;
    if (el("restDurationInput")) el("restDurationInput").value = String(restSec);
    if (!state.timerInterval) {
      state.timerRemaining = restSec;
      renderTimerDisplay();
    }
    updateRepModeVisibility("log");
  }

  const exLogs = state.logs.filter((l) => l.exercise_id === exId);
  const todayLogsCount = exLogs.filter((l) => String(l.log_date).slice(0, 10) === activeDate).length;
  const activeTargetSets = parseInt(el("logTargetSetsInput")?.value, 10) || targetSets;
  const activeRepMode = el("logRepModeSelect")?.value || repMode;
  const activeRepMin = parseInt(el("logRepRangeMinInput")?.value, 10) || repMin;
  const activeRepMax = parseInt(el("logRepRangeMaxInput")?.value, 10) || repMax;

  el("timerSetsProgress").textContent = `Serie ${todayLogsCount} / ${activeTargetSets}`;
  renderExerciseSetsSheet(ex, planMatch, exLogs, activeDate, activeRepMode, activeRepMin, activeRepMax, activeTargetSets);

  const currentSetNum = parseInt(el("logSetInput")?.value, 10) || 1;
  const sameSetPrev = exLogs.find((l) => Number(l.set_number) === currentSetNum) || exLogs[0] || null;

  if (!sameSetPrev) {
    el("lastExerciseHint").textContent = `Nessuna serie precedente registrata per ${ex?.name || "questo esercizio"}.`;
  } else {
    el("lastExerciseHint").innerHTML =
      `<strong>Riferimento precedente (${formatDateIT(sameSetPrev.log_date)} · Serie #${escapeHtml(sameSetPrev.set_number)}):</strong> ` +
      `<span class="badge badge-red">${escapeHtml(sameSetPrev.weight_kg)} kg</span>` +
      `<span class="badge">${escapeHtml(sameSetPrev.reps)} reps</span>`;
  }

  const recentForEx = exLogs.slice(0, 4);
  if (recentForEx.length === 0) {
    el("previousSetsList").innerHTML = '<div class="muted">Storico vuoto per questo esercizio.</div>';
  } else {
    el("previousSetsList").innerHTML = recentForEx.map((row) => `
      <div class="muted" style="margin-bottom: 4px;">
        • ${formatDateIT(row.log_date)} — Serie #${escapeHtml(row.set_number)}: <strong>${escapeHtml(row.weight_kg)} kg</strong> × <strong>${escapeHtml(row.reps)} reps</strong>
        ${row.notes ? ` (${escapeHtml(row.notes)})` : ""}
      </div>
    `).join("");
  }
}

async function saveLog() {
  el("logStatus").textContent = "";
  const log_date = el("logDateInput").value || todayISO();
  const exercise_id = el("logExerciseSelect").value;
  const set_number = parseInt(el("logSetInput").value, 10);
  const safeSetNumber = Number.isNaN(set_number) ? 1 : set_number;
  const weight_kg = parseFloat(el("logWeightInput").value);
  const reps = parseInt(el("logRepsInput").value, 10);
  const rep_mode = el("logRepModeSelect")?.value || "range";
  const rep_min = rep_mode === "single" ? reps : (parseInt(el("logRepRangeMinInput").value, 10) || null);
  const rep_max = rep_mode === "single" ? reps : (parseInt(el("logRepRangeMaxInput").value, 10) || null);
  const limb_mode = el("logUnilateralSelect")?.value || "bilateral";
  const is_unilateral = limb_mode !== "bilateral";
  const notes = el("logNotesInput").value.trim();

  if (!exercise_id) {
    el("logStatus").textContent = "Seleziona un esercizio.";
    return;
  }
  if (Number.isNaN(weight_kg) || Number.isNaN(reps)) {
    el("logStatus").textContent = "Inserisci carico (kg) e ripetizioni.";
    return;
  }

  const fullPayload = {
    user_id: state.user.id,
    exercise_id,
    log_date,
    set_number: safeSetNumber,
    weight_kg,
    reps,
    rep_mode,
    rep_min,
    rep_max,
    limb_mode,
    is_unilateral,
    notes: notes || ""
  };

  let { error } = await supabaseClient.from("workout_logs").insert(fullPayload);
  if (error) {
    const fallbackRes = await supabaseClient.from("workout_logs").insert({
      user_id: state.user.id,
      exercise_id,
      log_date,
      set_number: safeSetNumber,
      weight_kg,
      reps,
      notes: notes || ""
    });
    error = fallbackRes.error;
  }

  if (error) {
    el("logStatus").textContent = `Errore salvataggio: ${error.message}`;
    return;
  }

  const targetSets = parseInt(el("logTargetSetsInput")?.value, 10) || 3;
  const nextSet = safeSetNumber < targetSets ? safeSetNumber + 1 : 1;
  el("logSetInput").value = String(nextSet);
  el("logNotesInput").value = "";
  el("logStatus").textContent = "Serie salvata!";

  await loadAllData();

  if (el("autoStartTimerCheck")?.checked) {
    const restSec = parseInt(el("restDurationInput")?.value, 10) || 90;
    if (restSec > 0) startTimer(restSec);
  }
}

async function deleteLog(id) {
  const { error } = await supabaseClient.from("workout_logs").delete().eq("id", id).eq("user_id", state.user.id);
  if (error) {
    alert(`Errore eliminazione serie: ${error.message}`);
    return;
  }
  await loadAllData();
}

function renderHistory() {
  const filterExId = el("historyFilterSelect").value;
  const filtered = filterExId
    ? state.logs.filter((l) => l.exercise_id === filterExId)
    : state.logs;

  if (filtered.length === 0) {
    el("historyList").innerHTML = '<div class="muted">Nessuna serie trovata per il filtro selezionato.</div>';
    return;
  }

  el("historyList").innerHTML = filtered.map((log) => {
    const ex = getExerciseById(log.exercise_id);
    const exName = ex ? ex.name : "Esercizio";
    const limbMode = inferLimbMode(ex?.muscle_group, log.limb_mode || ex?.limb_mode, Boolean(log.is_unilateral || ex?.is_unilateral));
    const limbLabel = getLimbLabel(limbMode);
    const repMode = log.rep_mode || ((log.rep_min && log.rep_max) ? "range" : "single");
    const repLabel = formatRepSpec(repMode, log.rep_min ?? ex?.rep_min, log.rep_max ?? ex?.rep_max);

    return `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(exName)}</strong>
          <div class="muted">${formatDateIT(log.log_date)} · Serie #${escapeHtml(log.set_number)}</div>
          <div>
            <span class="badge">${escapeHtml(log.weight_kg)} kg</span>
            <span class="badge">${escapeHtml(log.reps)} reps</span>
            ${limbLabel ? `<span class="badge badge-red">${escapeHtml(limbLabel)}</span>` : ""}
            ${repLabel ? `<span class="badge">${escapeHtml(repLabel)}</span>` : ""}
            ${log.notes ? `<span class="badge">${escapeHtml(log.notes)}</span>` : ""}
          </div>
        </div>
        <button class="btn btn-danger" onclick="deleteLog('${escapeHtml(log.id)}')">Elimina</button>
      </div>
    `;
  }).join("");
}

function bindEvents() {
  syncLogoAssets();
  initLinks();

  el("loginBtn").addEventListener("click", signIn);
  el("signupBtn").addEventListener("click", signUp);
  el("logoutBtn").addEventListener("click", signOut);

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
  });

  el("quickGoLogBtn").addEventListener("click", () => setActiveTab("log"));
  el("dashboardStartSessionBtn")?.addEventListener("click", () => startWorkoutSession());
  el("startSessionBtn")?.addEventListener("click", () => startWorkoutSession());
  el("endActiveSessionBtn")?.addEventListener("click", () => {
    state.activeSessionDayId = null;
    renderActiveSessionBanner();
  });

  el("addDayBtn").addEventListener("click", addDay);
  el("seedPlanBtn").addEventListener("click", seedDefaultWorkoutPlan);
  el("addExerciseBtn").addEventListener("click", () => addExercise(false));
  el("addAndAssignExerciseBtn")?.addEventListener("click", () => addExercise(true));

  el("exGroupInput").addEventListener("change", applySuggestedLimbForGroup);
  el("exRepModeSelect").addEventListener("change", () => updateRepModeVisibility("ex"));
  el("logRepModeSelect").addEventListener("change", () => {
    updateRepModeVisibility("log");
    syncLogWithSelectedExercise(false);
  });
  el("logRepRangeMinInput").addEventListener("input", () => syncLogWithSelectedExercise(false));
  el("logRepRangeMaxInput").addEventListener("input", () => syncLogWithSelectedExercise(false));

  el("calPrevMonthBtn")?.addEventListener("click", () => changeCalendarMonth(-1));
  el("calNextMonthBtn")?.addEventListener("click", () => changeCalendarMonth(1));
  el("calTodayBtn")?.addEventListener("click", jumpCalendarToToday);

  el("saveLogBtn").addEventListener("click", saveLog);
  el("logExerciseSelect").addEventListener("change", () => {
    renderActiveSessionBanner();
    syncLogWithSelectedExercise(true);
  });
  el("logSetInput").addEventListener("input", () => syncLogWithSelectedExercise(false));
  el("logTargetSetsInput").addEventListener("input", () => syncLogWithSelectedExercise(false));
  el("logDateInput").addEventListener("change", () => {
    const val = el("logDateInput").value;
    if (val) {
      const [y, m] = val.split("-").map(Number);
      if (!Number.isNaN(y) && !Number.isNaN(m)) {
        state.calYear = y;
        state.calMonth = m - 1;
      }
    }
    renderMiniCalendar();
    renderActiveSessionBanner();
    syncLogWithSelectedExercise(false);
  });
  el("historyFilterSelect").addEventListener("change", renderHistory);

  el("startTimerBtn").addEventListener("click", () => {
    const sec = parseInt(el("restDurationInput").value, 10) || 90;
    startTimer(sec);
  });
  el("pauseTimerBtn").addEventListener("click", pauseTimer);
  el("resetTimerBtn").addEventListener("click", resetTimer);

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    handleAuthSession(session);
  });

  supabaseClient.auth.getSession().then(({ data }) => {
    handleAuthSession(data?.session || null);
  });
}

document.addEventListener("DOMContentLoaded", bindEvents);
