const SUPABASE_URL = "https://fbuvknnpcqzusddjukgx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_BUW6AcGy64MurZWGyQeiPw_611HI7ul";
const FOOD_APP_URL = "https://myfoodplanner.vercel.app";

const sb =
  window.supabase && typeof window.supabase.createClient === "function"
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

const state = {
  user: null,
  exercises: [],
  days: [],
  planItems: [],
  logs: [],
  selectedDayId: null,
  activeTab: "dashboard",
};

const el = (id) => document.getElementById(id);

function setAuthMessage(text, isSuccess = false) {
  const box = el("authMessage");
  box.style.color = isSuccess ? "var(--accent-hover)" : "var(--danger)";
  box.textContent = text || "";
}

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("hidden", panel.id !== `tab-${tabName}`);
  });
  if (tabName === "log") updateLastExerciseHint();
}

async function refreshAllData() {
  if (!sb || !state.user) return;

  const [exRes, daysRes, itemsRes, logsRes] = await Promise.all([
    sb.from("workout_exercises").select("*").order("name", { ascending: true }),
    sb.from("workout_days").select("*").order("sort_order", { ascending: true }),
    sb.from("workout_plan_items").select("*").order("sort_order", { ascending: true }),
    sb
      .from("workout_logs")
      .select("*")
      .order("log_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (exRes.error) console.error(exRes.error);
  if (daysRes.error) console.error(daysRes.error);
  if (itemsRes.error) console.error(itemsRes.error);
  if (logsRes.error) console.error(logsRes.error);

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

function getExerciseName(id) {
  return state.exercises.find((e) => e.id === id)?.name || "Esercizio";
}

function renderAll() {
  renderDashboard();
  renderExerciseSelects();
  renderExercisesList();
  renderPlanTab();
  renderHistoryTab();
  updateLastExerciseHint();
}

function renderDashboard() {
  const today = todayISO();
  const todaySets = state.logs.filter((l) => l.log_date === today).length;

  el("statTodaySets").textContent = String(todaySets);
  el("statDaysCount").textContent = String(state.days.length);
  el("statExercisesCount").textContent = String(state.exercises.length);

  const recent = state.logs.slice(0, 6);
  if (recent.length === 0) {
    el("dashboardRecentLogs").innerHTML = `<p class="muted">Nessuna serie registrata ancora.</p>`;
    return;
  }

  el("dashboardRecentLogs").innerHTML = recent
    .map(
      (item) => `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(getExerciseName(item.exercise_id))}</strong>
          <div class="muted">
            ${escapeHtml(item.log_date)} · Serie ${item.set_number}: <strong>${item.weight_kg} kg</strong> × <strong>${item.reps}</strong> rep
            ${item.notes ? ` · <em>${escapeHtml(item.notes)}</em>` : ""}
          </div>
        </div>
      </div>
    `
    )
    .join("");
}

function renderExerciseSelects() {
  const optionsHtml =
    state.exercises.length === 0
      ? `<option value="">Aggiungi prima un esercizio</option>`
      : state.exercises
          .map((ex) => `<option value="${ex.id}">${escapeHtml(ex.name)} (${escapeHtml(ex.muscle_group)})</option>`)
          .join("");

  const prevPlanVal = el("planExerciseSelect").value;
  const prevLogVal = el("logExerciseSelect").value;
  const prevHistVal = el("historyFilterSelect").value;

  el("planExerciseSelect").innerHTML = optionsHtml;
  el("logExerciseSelect").innerHTML = optionsHtml;
  el("historyFilterSelect").innerHTML =
    `<option value="">Tutti gli esercizi</option>` +
    state.exercises.map((ex) => `<option value="${ex.id}">${escapeHtml(ex.name)}</option>`).join("");

  if (prevPlanVal && state.exercises.some((e) => e.id === prevPlanVal)) el("planExerciseSelect").value = prevPlanVal;
  if (prevLogVal && state.exercises.some((e) => e.id === prevLogVal)) el("logExerciseSelect").value = prevLogVal;
  if (prevHistVal && state.exercises.some((e) => e.id === prevHistVal)) el("historyFilterSelect").value = prevHistVal;
}

function renderExercisesList() {
  if (state.exercises.length === 0) {
    el("exercisesList").innerHTML = `<p class="muted">Nessun esercizio ancora presente nel catalogo.</p>`;
    return;
  }

  el("exercisesList").innerHTML = state.exercises
    .map(
      (ex) => `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(ex.name)}</strong>
          <div>
            <span class="badge">${escapeHtml(ex.muscle_group)}</span>
            ${ex.sub_focus ? `<span class="badge">${escapeHtml(ex.sub_focus)}</span>` : ""}
            ${ex.equipment ? `<span class="badge">${escapeHtml(ex.equipment)}</span>` : ""}
          </div>
          ${ex.notes ? `<p class="muted" style="margin-top:6px;">${escapeHtml(ex.notes)}</p>` : ""}
        </div>
        <button class="btn btn-danger" onclick="deleteExercise('${ex.id}')">Elimina</button>
      </div>
    `
    )
    .join("");
}

function renderPlanTab() {
  if (state.days.length === 0) {
    el("dayPills").innerHTML = `<p class="muted">Crea la tua prima sessione qui sopra.</p>`;
    el("selectedDayEditor").classList.add("hidden");
    return;
  }

  el("dayPills").innerHTML = state.days
    .map(
      (d) => `
      <button class="pill ${d.id === state.selectedDayId ? "active" : ""}" onclick="selectDay('${d.id}')">
        ${escapeHtml(d.title)}
      </button>
    `
    )
    .join("");

  const activeDay = state.days.find((d) => d.id === state.selectedDayId) || state.days[0];
  state.selectedDayId = activeDay.id;
  el("selectedDayEditor").classList.remove("hidden");
  el("selectedDayTitle").textContent = `${activeDay.title}${activeDay.focus_label ? ` — ${activeDay.focus_label}` : ""}`;

  const dayItems = state.planItems.filter((item) => item.workout_day_id === activeDay.id);
  if (dayItems.length === 0) {
    el("planItemsList").innerHTML = `<p class="muted">Nessun esercizio assegnato a questa sessione.</p>`;
    return;
  }

  el("planItemsList").innerHTML = dayItems
    .map(
      (item) => `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(getExerciseName(item.exercise_id))}</strong>
          <div class="muted">
            ${item.target_sets} serie × ${escapeHtml(item.target_reps)} rep · Recupero ${item.rest_sec}s
          </div>
        </div>
        <button class="btn btn-danger" onclick="deletePlanItem('${item.id}')">Rimuovi</button>
      </div>
    `
    )
    .join("");
}

function renderHistoryTab() {
  const filterId = el("historyFilterSelect").value;
  const filtered = filterId ? state.logs.filter((l) => l.exercise_id === filterId) : state.logs;

  if (filtered.length === 0) {
    el("historyList").innerHTML = `<p class="muted">Nessuna serie trovata per questo filtro.</p>`;
    return;
  }

  el("historyList").innerHTML = filtered
    .map(
      (item) => `
      <div class="list-item">
        <div>
          <strong>${escapeHtml(getExerciseName(item.exercise_id))}</strong>
          <div class="muted">
            ${escapeHtml(item.log_date)} · Serie ${item.set_number}: <strong>${item.weight_kg} kg</strong> × <strong>${item.reps}</strong> rep
            ${item.notes ? ` · <em>${escapeHtml(item.notes)}</em>` : ""}
          </div>
        </div>
        <button class="btn btn-danger" onclick="deleteLog('${item.id}')">Elimina</button>
      </div>
    `
    )
    .join("");
}

function updateLastExerciseHint() {
  const exId = el("logExerciseSelect").value;
  if (!exId) {
    el("lastExerciseHint").textContent = "";
    return;
  }
  const prev = state.logs.find((l) => l.exercise_id === exId);
  if (!prev) {
    el("lastExerciseHint").textContent = "Nessuna registrazione precedente per questo esercizio.";
    return;
  }
  el("lastExerciseHint").textContent =
    `Ultima volta (${prev.log_date}, serie ${prev.set_number}): ${prev.weight_kg} kg × ${prev.reps} rep`;
}

window.selectDay = (dayId) => {
  state.selectedDayId = dayId;
  renderPlanTab();
};

window.deleteExercise = async (id) => {
  if (!sb) return;
  const { error } = await sb.from("workout_exercises").delete().eq("id", id);
  if (!error) await refreshAllData();
};

window.deletePlanItem = async (id) => {
  if (!sb) return;
  const { error } = await sb.from("workout_plan_items").delete().eq("id", id);
  if (!error) await refreshAllData();
};

window.deleteLog = async (id) => {
  if (!sb) return;
  const { error } = await sb.from("workout_logs").delete().eq("id", id);
  if (!error) await refreshAllData();
};

function bindEvents() {
  el("foodAppLink").href = FOOD_APP_URL;
  el("dashboardFoodBtn").href = FOOD_APP_URL;
  el("logDateInput").value = todayISO();

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setTab(btn.dataset.tab));
  });

  el("quickGoLogBtn").addEventListener("click", () => setTab("log"));
  el("logExerciseSelect").addEventListener("change", updateLastExerciseHint);
  el("historyFilterSelect").addEventListener("change", renderHistoryTab);

  el("loginBtn").addEventListener("click", async () => {
    setAuthMessage("");
    if (!sb) {
      setAuthMessage("Client Supabase non inizializzato. Controlla lo script CDN o la configurazione.");
      return;
    }

    const email = el("emailInput").value.trim();
    const password = el("passwordInput").value;
    if (!email || !password) {
      setAuthMessage("Inserisci sia email che password.");
      return;
    }

    setAuthMessage("Accesso in corso...", true);
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthMessage(error.message);
      return;
    }
    if (data?.session) {
      handleAuthSession(data.session);
    }
  });

  el("signupBtn").addEventListener("click", async () => {
    setAuthMessage("");
    if (!sb) {
      setAuthMessage("Client Supabase non inizializzato. Controlla lo script CDN o la configurazione.");
      return;
    }

    const email = el("emailInput").value.trim();
    const password = el("passwordInput").value;
    if (!email || !password) {
      setAuthMessage("Inserisci sia email che password per registrarti.");
      return;
    }

    setAuthMessage("Registrazione in corso...", true);
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) {
      setAuthMessage(error.message);
      return;
    }
    if (data?.session) {
      handleAuthSession(data.session);
    } else {
      setAuthMessage("Registrazione inviata. Controlla la casella email se è richiesta la conferma.", true);
    }
  });

  el("logoutBtn").addEventListener("click", async () => {
    if (!sb) return;
    await sb.auth.signOut();
  });

  el("addExerciseBtn").addEventListener("click", async () => {
    el("exStatus").textContent = "";
    const name = el("exNameInput").value.trim();
    if (!name || !state.user || !sb) return;

    const { error } = await sb.from("workout_exercises").insert({
      user_id: state.user.id,
      name,
      muscle_group: el("exGroupInput").value,
      sub_focus: el("exSubFocusInput").value.trim(),
      equipment: el("exEquipInput").value.trim(),
      notes: el("exNotesInput").value.trim(),
    });

    if (error) {
      el("exStatus").textContent = error.message;
      return;
    }

    el("exNameInput").value = "";
    el("exSubFocusInput").value = "";
    el("exEquipInput").value = "";
    el("exNotesInput").value = "";
    el("exStatus").textContent = "Esercizio salvato.";
    await refreshAllData();
  });

  el("addDayBtn").addEventListener("click", async () => {
    el("planStatus").textContent = "";
    const title = el("dayTitleInput").value.trim();
    if (!title || !state.user || !sb) return;

    const { data, error } = await sb
      .from("workout_days")
      .insert({
        user_id: state.user.id,
        title,
        focus_label: el("dayFocusInput").value.trim(),
        sort_order: state.days.length + 1,
      })
      .select()
      .single();

    if (error) {
      el("planStatus").textContent = error.message;
      return;
    }

    state.selectedDayId = data.id;
    el("dayTitleInput").value = "";
    el("dayFocusInput").value = "";
    el("planStatus").textContent = "Sessione aggiunta.";
    await refreshAllData();
  });

  el("addPlanItemBtn").addEventListener("click", async () => {
    const exerciseId = el("planExerciseSelect").value;
    if (!state.selectedDayId || !exerciseId || !state.user || !sb) return;

    const { error } = await sb.from("workout_plan_items").insert({
      user_id: state.user.id,
      workout_day_id: state.selectedDayId,
      exercise_id: exerciseId,
      target_sets: Number(el("planSetsInput").value) || 3,
      target_reps: el("planRepsInput").value.trim() || "8-12",
      rest_sec: Number(el("planRestInput").value) || 90,
      sort_order: state.planItems.filter((i) => i.workout_day_id === state.selectedDayId).length + 1,
    });

    if (!error) await refreshAllData();
  });

  el("saveLogBtn").addEventListener("click", async () => {
    el("logStatus").textContent = "";
    const exerciseId = el("logExerciseSelect").value;
    if (!exerciseId || !state.user || !sb) return;

    const { error } = await sb.from("workout_logs").insert({
      user_id: state.user.id,
      exercise_id: exerciseId,
      workout_day_id: state.selectedDayId,
      log_date: el("logDateInput").value || todayISO(),
      set_number: Number(el("logSetInput").value) || 1,
      weight_kg: Number(el("logWeightInput").value) || 0,
      reps: Number(el("logRepsInput").value) || 0,
      notes: el("logNotesInput").value.trim(),
    });

    if (error) {
      el("logStatus").textContent = error.message;
      return;
    }

    el("logSetInput").value = String((Number(el("logSetInput").value) || 1) + 1);
    el("logNotesInput").value = "";
    el("logStatus").textContent = "Serie salvata!";
    await refreshAllData();
  });
}

async function init() {
  bindEvents();

  if (!sb) {
    setAuthMessage("Impossibile caricare il SDK di Supabase.");
    return;
  }

  try {
    const {
      data: { session },
      error,
    } = await sb.auth.getSession();

    if (error) {
      setAuthMessage(error.message);
    }
    handleAuthSession(session);
  } catch (err) {
    setAuthMessage("Errore di connessione a Supabase: " + (err?.message || err));
  }

  sb.auth.onAuthStateChange((_event, nextSession) => {
    handleAuthSession(nextSession);
  });
}

function handleAuthSession(session) {
  state.user = session?.user || null;
  if (state.user) {
    setAuthMessage("");
    el("authSection").classList.add("hidden");
    el("appSection").classList.remove("hidden");
    el("logoutBtn").classList.remove("hidden");
    el("userEmailLabel").textContent = state.user.email || "Account connesso";
    refreshAllData();
  } else {
    el("authSection").classList.remove("hidden");
    el("appSection").classList.add("hidden");
    el("logoutBtn").classList.add("hidden");
    el("userEmailLabel").textContent = "Gestione allenamenti, scheda e carichi";
  }
}

init();
