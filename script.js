

        // ==========================================
        // SISTEMA DE NAVEGAÇÃO
        // ==========================================
        function switchApp(appId) {
            const freteApp = document.getElementById('app-frete');
            const matrizApp = document.getElementById('app-matriz');
            const conferenciaApp = document.getElementById('app-conferencia');

            // Reseta todos antes de aplicar o estado do app selecionado
            freteApp.style.display = 'none';
            matrizApp.style.display = 'none';
            conferenciaApp.style.display = 'none';
            document.body.classList.remove('bg-gray-100');
            document.body.style.backgroundColor = '';

            if (appId === 'frete') {
                freteApp.style.display = 'block';
                document.body.classList.add('bg-gray-100'); 
            } else if (appId === 'matriz') {
                matrizApp.style.display = 'flex'; 
                document.body.style.backgroundColor = 'var(--matriz-bg)';
            } else if (appId === 'conferencia') {
                conferenciaApp.style.display = 'block';
                document.body.style.backgroundColor = '#EAF1E9';
            }
        }

        // ==========================================
        // DADOS E PERSISTÊNCIA (INTEGRADA)
        // ==========================================
        const defaultFreteCities = [
            { name: "Janaúba", p28: 15960, p24: 14490 },
            { name: "Delfinópolis", p28: 11340, p24: 10395 },
            { name: "Araçuaí", p28: 15540, p24: 13965 },
	    { name: "Jequitinhonha", p28: 15540, p24: 13965 },
            { name: "Pirapora", p28: 12600, p24: 11445 },
            { name: "Lassance", p28: 11445, p24: 10395 },
            { name: "Nova Porteirinha", p28: 15960, p24: 14490 },
            { name: "Francisco Sá", p28: 15960, p24: 14490 },
            { name: "São Francisco", p28: 16380, p24: 14910 },
            { name: "Capitão Enéas", p28: 15960, p24: 14490 },
            { name: "Verdelândia", p28: 17010, p24: 15435 },
            { name: "Itacarambi", p28: 17010, p24: 15435 },
            { name: "Espinosa", p28: 17010, p24: 15435 },
            { name: "Jaíba", p28: 17010, p24: 15435 },
	    { name: "Matias Cardoso", p28: 17010, p24: 15435 }
        ];
        // Mude este valor sempre que quiser forçar a lista padrão acima a sobrescrever a lista salva no navegador.
        const FRETE_CITIES_VERSION = '2026-12-12';

        function loadJSON(key, fallback) {
            try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
            catch (e) { return fallback; }
        }
        function escHtml(s) {
            return String(s === null || s === undefined ? '' : s)
                .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        }
        function fmtBRL(v) { return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
        function fmtKgBR(v) { return (Number(v) || 0).toLocaleString('pt-BR') + ' KG'; }
        function setText(id, text) { const el = document.getElementById(id); if (el) el.innerText = text; }

        // ----- Municípios (a lista nova sobrescreve a salva uma única vez) -----
        let freteCities;
        if (localStorage.getItem('frete_cities_version') !== FRETE_CITIES_VERSION) {
            freteCities = defaultFreteCities.map(c => ({ ...c }));
            localStorage.setItem('frete_cities', JSON.stringify(freteCities));
            localStorage.setItem('frete_cities_version', FRETE_CITIES_VERSION);
        } else {
            freteCities = loadJSON('frete_cities', null);
            if (!Array.isArray(freteCities) || freteCities.length === 0) freteCities = defaultFreteCities.map(c => ({ ...c }));
        }

        // ----- Placas pré-cadastradas: { plate, pallets: 'p28' | 'p24' } -----
        let fretePlates = loadJSON('frete_plates', []);
        if (!Array.isArray(fretePlates)) fretePlates = [];
        fretePlates = fretePlates
            .filter(p => p && p.plate)
            .map(p => ({ plate: String(p.plate), pallets: p.pallets === 'p24' ? 'p24' : 'p28' }));

        // ----- Cargas: { id, plate, carreta, notes: [{ colId, city, number, place, weight }] } -----
        function newLoadId() { return 'load_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
        function normalizeNotes(arr) {
            if (!Array.isArray(arr)) return [];
            return arr.map(n => ({
                colId: n.colId || null,
                city: n.city || '',
                number: n.number || '',
                place: n.place || '',
                weight: Math.max(0, Number(n.weight) || 0)
            }));
        }
        let freteLoads = loadJSON('frete_loads', null);
        if (!Array.isArray(freteLoads) || freteLoads.length === 0) {
            // Migração: as notas que já estavam salvas viram a "Carga 1"
            freteLoads = [{ id: newLoadId(), plate: '', carreta: 'p28', notes: normalizeNotes(loadJSON('frete_notes', [])) }];
        } else {
            freteLoads = freteLoads.map(l => ({
                id: l.id || newLoadId(),
                plate: l.plate || '',
                carreta: l.carreta === 'p24' ? 'p24' : 'p28',
                notes: normalizeNotes(l.notes)
            }));
        }
        let matrizColunasExtra = {};

        function saveFreteStorage() { localStorage.setItem('frete_cities', JSON.stringify(freteCities)); }
        function saveFretePlates() { localStorage.setItem('frete_plates', JSON.stringify(fretePlates)); }
        function saveFreteLoads() { localStorage.setItem('frete_loads', JSON.stringify(freteLoads)); }
        function saveFreteNotesStorage() { saveFreteLoads(); } // compatibilidade com o código da Matriz
        saveFreteLoads();

        // ==========================================
        // APP 1: FRETE LÓGICA E RENDERIZAÇÃO
        // ==========================================
        function initFrete() { renderPlatesAdmin(); renderAdminTable(); renderLoads(); }

        // ---------- helpers ----------
        function plateKey(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
        function cleanPlate(v) {
            const c = String(v || '').toUpperCase().replace(/\s+/g, ' ').trim();
            return plateKey(c) ? c : '';
        }
        function findPlateIndex(v) {
            const k = plateKey(v);
            if (!k) return -1;
            return fretePlates.findIndex(p => plateKey(p.plate) === k);
        }
        function palletsLabel(t) { return t === 'p24' ? '24 paletes' : '28 paletes'; }
        function getLoad(id) { return freteLoads.find(l => l.id === id); }
        function findNoteByColId(colId) {
            for (const load of freteLoads) {
                const index = load.notes.findIndex(n => n.colId === colId);
                if (index >= 0) return { load, index };
            }
            return null;
        }

        // ---------- cadastro de municípios ----------
        function renderAdminTable() {
            const tbody = document.getElementById('adminCitiesTableBody'); tbody.innerHTML = '';
            freteCities.forEach((city, index) => {
                tbody.innerHTML += `<tr><td class="p-2 font-medium text-gray-900">${escHtml(city.name)}</td><td class="p-2">${city.p28}</td><td class="p-2">${city.p24}</td><td class="p-2 text-center"><button onclick="deleteCity(${index})" class="text-red-600 hover:text-red-800 font-medium">Excluir</button></td></tr>`;
            });
        }

        function addNewCity() {
            const name = document.getElementById('newCityName').value.trim();
            const p28 = parseFloat(document.getElementById('newCityP28').value);
            const p24 = parseFloat(document.getElementById('newCityP24').value);
            if (!name || isNaN(p28) || isNaN(p24)) return alert("Preencha corretamente.");
            if (freteCities.some(c => c.name.toLowerCase() === name.toLowerCase())) return alert("Município já cadastrado!");
            freteCities.push({ name, p28, p24 }); saveFreteStorage();
            document.getElementById('newCityName').value = ''; document.getElementById('newCityP28').value = ''; document.getElementById('newCityP24').value = '';
            renderAdminTable(); renderLoads();
        }

        function deleteCity(index) {
            if (confirm(`Excluir município "${freteCities[index].name}"?`)) { freteCities.splice(index, 1); saveFreteStorage(); renderAdminTable(); renderLoads(); }
        }

        // ---------- cadastro de placas ----------
        function renderPlatesAdmin() {
            const tbody = document.getElementById('platesTableBody');
            if (!tbody) return;
            if (fretePlates.length === 0) {
                tbody.innerHTML = '<tr><td colspan="3" class="p-3 text-center text-gray-400">Nenhuma placa cadastrada ainda.</td></tr>';
                return;
            }
            tbody.innerHTML = fretePlates.map((p, i) => `
                <tr>
                    <td class="p-2"><input type="text" value="${escHtml(p.plate)}" onchange="renamePlate(${i}, this.value)" maxlength="12" class="w-full uppercase font-semibold bg-transparent border border-transparent hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded p-1 outline-none transition"></td>
                    <td class="p-2">
                        <select onchange="setPlatePallets(${i}, this.value)" class="bg-transparent border border-transparent hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded p-1 outline-none cursor-pointer">
                            <option value="p28" ${p.pallets === 'p28' ? 'selected' : ''}>28 paletes</option>
                            <option value="p24" ${p.pallets === 'p24' ? 'selected' : ''}>24 paletes</option>
                        </select>
                    </td>
                    <td class="p-2 text-center"><button onclick="deletePlate(${i})" class="text-red-600 hover:text-red-800 font-medium">Excluir</button></td>
                </tr>`).join('');
        }

        function addNewPlate() {
            const plate = cleanPlate(document.getElementById('newPlateName').value);
            const pallets = document.getElementById('newPlatePallets').value === 'p24' ? 'p24' : 'p28';
            if (!plate) return alert("Digite a placa.");
            if (findPlateIndex(plate) >= 0) return alert("Placa já cadastrada!");
            fretePlates.push({ plate, pallets }); saveFretePlates();
            document.getElementById('newPlateName').value = '';
            renderPlatesAdmin();
        }

        function renamePlate(index, value) {
            const plate = cleanPlate(value);
            const oldPlate = fretePlates[index].plate;
            const dup = findPlateIndex(plate);
            if (!plate || (dup >= 0 && dup !== index)) {
                alert(!plate ? "Digite a placa." : "Já existe outra placa com esse número.");
                renderPlatesAdmin(); return;
            }
            fretePlates[index].plate = plate; saveFretePlates();
            // as cargas que usavam a placa antiga passam a mostrar o novo número
            let changed = false;
            freteLoads.forEach(l => { if (plateKey(l.plate) === plateKey(oldPlate)) { l.plate = plate; changed = true; } });
            if (changed) { saveFreteLoads(); renderLoads(); }
            renderPlatesAdmin();
        }

        function setPlatePallets(index, value) {
            fretePlates[index].pallets = value === 'p24' ? 'p24' : 'p28';
            saveFretePlates();
        }

        function deletePlate(index) {
            if (!confirm(`Excluir a placa "${fretePlates[index].plate}" da lista de placas salvas?`)) return;
            fretePlates.splice(index, 1); saveFretePlates(); renderPlatesAdmin();
        }

        // ---------- campo de placa em cada carga (lista de sugestões) ----------
        function renderPlateList(loadId) {
            const box = document.getElementById('plateList-' + loadId);
            const input = document.getElementById('plate-' + loadId);
            if (!box || !input) return;
            const key = plateKey(input.value);
            const exact = fretePlates.some(p => plateKey(p.plate) === key);
            let html;
            if (fretePlates.length === 0) {
                html = '<div class="p-3 text-xs text-gray-400">Nenhuma placa salva. Digite uma nova: ela será salva automaticamente.</div>';
            } else {
                const items = fretePlates
                    .map((p, i) => ({ p, i }))
                    .filter(o => !key || exact || plateKey(o.p.plate).includes(key));
                if (items.length === 0) {
                    html = '<div class="p-3 text-xs text-gray-400">Placa nova: será salva ao confirmar.</div>';
                } else {
                    html = items.map(o => `<div onmousedown="event.preventDefault(); pickPlate('${loadId}', ${o.i})" class="flex items-center justify-between gap-2 px-3 py-2 hover:bg-blue-50 cursor-pointer border-b border-gray-100 last:border-b-0">
                        <span class="text-sm font-semibold text-gray-800 break-all leading-tight">${escHtml(o.p.plate)}</span>
                        <button type="button" title="Remover dos salvos" onmousedown="event.preventDefault(); event.stopPropagation(); removePlateFromList('${loadId}', ${o.i})" class="px-1.5 text-red-400 hover:text-red-600 font-bold">✕</button>
                    </div>`).join('');
                }
            }
            box.innerHTML = html;
            box.classList.remove('hidden');
        }
        // ✕ na lista: remove a placa dos salvos (a carga que está usando o texto continua funcionando)
        function removePlateFromList(loadId, plateIndex) {
            const p = fretePlates[plateIndex]; if (!p) return;
            if (confirm(`Remover a placa "${p.plate}" dos salvos?`)) {
                fretePlates.splice(plateIndex, 1); saveFretePlates(); renderPlatesAdmin();
            }
            const input = document.getElementById('plate-' + loadId);
            if (input) { input.focus(); renderPlateList(loadId); }
        }
        function openPlateList(loadId) { renderPlateList(loadId); }
        function closePlateList(loadId) {
            const box = document.getElementById('plateList-' + loadId);
            if (box) box.classList.add('hidden');
        }
        function plateKeydown(ev, loadId) {
            if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); }
            else if (ev.key === 'Escape') { closePlateList(loadId); }
        }
        function pickPlate(loadId, plateIndex) {
            const p = fretePlates[plateIndex];
            const input = document.getElementById('plate-' + loadId);
            if (!p || !input) return;
            input.value = p.plate;
            commitPlate(loadId, p.plate);
            closePlateList(loadId);
        }
        function syncCarretaRadios(load) {
            document.querySelectorAll('input[name="carreta-' + load.id + '"]').forEach(r => { r.checked = (r.value === load.carreta); });
        }

        // Confirma a placa do campo:
        //  - se é uma placa já salva (outra), carrega os paletes dela;
        //  - se o campo já tinha uma placa salva e o texto foi alterado, a placa salva passa a ter o novo texto (mesmos paletes);
        //  - se o campo estava vazio e a placa é nova, ela é salva na lista.
        // Apagar o texto do campo NÃO apaga a placa da lista e o cálculo segue normal.
        function commitPlate(loadId, value) {
            const load = getLoad(loadId); if (!load) return;
            const clean = cleanPlate(value);
            const prev = load.plate;
            const prevIdx = prev ? findPlateIndex(prev) : -1;
            load.plate = clean;
            if (clean) {
                const idx = findPlateIndex(clean);
                if (idx >= 0 && idx !== prevIdx) {
                    // escolheu/digitou outra placa que já existe
                    load.plate = fretePlates[idx].plate;
                    load.carreta = fretePlates[idx].pallets;
                    syncCarretaRadios(load);
                } else if (prevIdx >= 0) {
                    // alterou o texto da placa que estava no campo: salva a alteração na placa salva
                    const oldPlate = fretePlates[prevIdx].plate;
                    fretePlates[prevIdx].plate = clean;
                    freteLoads.forEach(l => { if (l.id !== load.id && plateKey(l.plate) === plateKey(oldPlate)) l.plate = clean; });
                    saveFretePlates(); renderPlatesAdmin();
                    if (freteLoads.length > 1) { saveFreteLoads(); renderLoads(); return; }
                } else {
                    fretePlates.push({ plate: clean, pallets: load.carreta });
                    saveFretePlates(); renderPlatesAdmin();
                }
            }
            const input = document.getElementById('plate-' + loadId);
            if (input) input.value = load.plate;
            saveFreteLoads(); refreshLoadValues(loadId);
        }

        // Troca de paletes: se a carga tem placa, a placa guarda a nova configuração
        function setLoadCarreta(loadId, value) {
            const load = getLoad(loadId); if (!load) return;
            load.carreta = value === 'p24' ? 'p24' : 'p28';
            if (load.plate) {
                const idx = findPlateIndex(load.plate);
                if (idx >= 0) fretePlates[idx].pallets = load.carreta;
                else fretePlates.push({ plate: load.plate, pallets: load.carreta });
                saveFretePlates(); renderPlatesAdmin();
            }
            saveFreteLoads(); refreshLoadValues(loadId);
        }

        // ---------- cargas ----------
        function addLoad() {
            const id = newLoadId();
            freteLoads.push({ id, plate: '', carreta: 'p28', notes: [] });
            saveFreteLoads(); renderLoads();
            const el = document.getElementById('load-' + id);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        function removeLoad(loadId) {
            if (freteLoads.length <= 1) return;
            const idx = freteLoads.findIndex(l => l.id === loadId);
            if (idx < 0) return;
            if (!confirm(`Remover a Carga ${idx + 1} e todas as notas dela?`)) return;
            let matrizMudou = false;
            freteLoads[idx].notes.forEach(n => {
                if (n.colId && matrizColunasExtra[n.colId]) { matrizColunasExtra[n.colId].includeFrete = false; matrizMudou = true; }
            });
            if (matrizMudou) saveMatrizState();
            freteLoads.splice(idx, 1);
            saveFreteLoads(); renderLoads();
        }

        // Atualiza campos in-line do Frete e sincroniza de volta pra Matriz se for vinculado
        function updateNoteField(loadId, index, field, value) {
            const load = getLoad(loadId); if (!load || !load.notes[index]) return;
            const note = load.notes[index];
            if (field === 'weight') note.weight = Math.max(0, parseFloat(value) || 0);
            else note[field] = value;

            const colId = note.colId;
            if (colId && matrizColunasExtra[colId]) {
                if (field === 'place') matrizColunasExtra[colId].nome = value;
                if (field === 'number') matrizColunasExtra[colId].nf = value;
                if (field === 'weight') matrizColunasExtra[colId].kg = value;
                saveMatrizState();
            }

            saveFreteLoads(); refreshLoadValues(loadId);
        }

        // Inserção com TODOS os campos opcionais
        function addInlineFreteNote(loadId) {
            const load = getLoad(loadId); if (!load) return;
            const number = document.getElementById('inlineNumber-' + loadId).value.trim();
            const city = document.getElementById('inlineCity-' + loadId).value || '';
            const place = document.getElementById('inlinePlace-' + loadId).value.trim();
            const weight = parseFloat(document.getElementById('inlineWeight-' + loadId).value) || 0;

            load.notes.push({ colId: null, city, number, place, weight });
            saveFreteLoads(); renderLoads();
            const next = document.getElementById('inlineNumber-' + loadId);
            if (next) next.focus();
        }

        function removeFreteNote(loadId, index) {
            const load = getLoad(loadId); if (!load) return;
            const note = load.notes[index];
            if (note && note.colId && matrizColunasExtra[note.colId]) {
                matrizColunasExtra[note.colId].includeFrete = false;
                saveMatrizState();
            }
            load.notes.splice(index, 1);
            saveFreteLoads(); renderLoads();
        }

        // ---------- reordenar notas arrastando a alça (⋮⋮) para cima ou para baixo ----------
        let rowDrag = null;
        function startRowDrag(ev, loadId, index) {
            if (ev.button !== undefined && ev.button !== 0) return;
            ev.preventDefault();
            const tr = ev.currentTarget.closest('tr');
            rowDrag = { loadId, from: index, insertPos: index, tr, tbody: tr.parentElement };
            tr.style.opacity = '0.5';
            document.body.style.userSelect = 'none';
            document.body.style.cursor = 'grabbing';
            document.addEventListener('pointermove', onRowDragMove);
            document.addEventListener('pointerup', onRowDragEnd);
            document.addEventListener('pointercancel', onRowDragEnd);
        }
        function clearRowDragMarks() {
            if (!rowDrag) return;
            rowDrag.tbody.querySelectorAll('tr[data-note-row]').forEach(r => { r.style.boxShadow = ''; });
        }
        function onRowDragMove(ev) {
            if (!rowDrag) return;
            const rows = Array.from(rowDrag.tbody.querySelectorAll('tr[data-note-row]'));
            let pos = rows.length;
            for (let i = 0; i < rows.length; i++) {
                const rect = rows[i].getBoundingClientRect();
                if (ev.clientY < rect.top + rect.height / 2) { pos = i; break; }
            }
            rowDrag.insertPos = pos;
            clearRowDragMarks();
            if (pos < rows.length) rows[pos].style.boxShadow = 'inset 0 3px 0 #2563eb';
            else if (rows.length) rows[rows.length - 1].style.boxShadow = 'inset 0 -3px 0 #2563eb';
            if (ev.clientY < 60) window.scrollBy(0, -14);
            else if (ev.clientY > window.innerHeight - 60) window.scrollBy(0, 14);
        }
        function onRowDragEnd() {
            if (!rowDrag) return;
            document.removeEventListener('pointermove', onRowDragMove);
            document.removeEventListener('pointerup', onRowDragEnd);
            document.removeEventListener('pointercancel', onRowDragEnd);
            document.body.style.userSelect = '';
            document.body.style.cursor = '';
            clearRowDragMarks();
            rowDrag.tr.style.opacity = '';
            const { loadId, from, insertPos } = rowDrag;
            rowDrag = null;
            const to = insertPos > from ? insertPos - 1 : insertPos;
            if (to === from) return;
            const load = getLoad(loadId); if (!load) return;
            const [moved] = load.notes.splice(from, 1);
            load.notes.splice(to, 0, moved);
            saveFreteLoads(); renderLoads();
        }

        // ---------- cálculo (cada carga tem o seu próprio total de peso) ----------
        function computeLoad(load) {
            const totalWeight = load.notes.reduce((sum, n) => sum + (Number(n.weight) || 0), 0);
            let totalDistributed = 0;
            const values = load.notes.map(note => {
                const cityData = freteCities.find(c => c.name === note.city);
                let valor = 0;
                if (cityData && totalWeight > 0) {
                    const freteReferencia = load.carreta === 'p24' ? cityData.p24 : cityData.p28;
                    valor = ((Number(note.weight) || 0) / totalWeight) * freteReferencia;
                }
                totalDistributed += valor;
                return valor;
            });
            return { totalWeight, totalDistributed, values };
        }

        // Atualiza só os números na tela (sem redesenhar), para não perder o foco de quem está digitando
        function refreshLoadValues(loadId) {
            const load = getLoad(loadId); if (!load) return;
            const r = computeLoad(load);
            setText('w-' + loadId, fmtKgBR(r.totalWeight));
            setText('d-' + loadId, fmtBRL(r.totalDistributed));
            r.values.forEach((v, i) => setText('v-' + loadId + '-' + i, fmtBRL(v)));
            refreshGrandTotal();
        }

        function refreshGrandTotal() {
            const box = document.getElementById('grandTotalBox');
            if (!box) return;
            if (freteLoads.length < 2) { box.classList.add('hidden'); box.innerHTML = ''; return; }
            let w = 0, d = 0;
            freteLoads.forEach(l => { const r = computeLoad(l); w += r.totalWeight; d += r.totalDistributed; });
            box.classList.remove('hidden');
            box.innerHTML = `
                <h2 class="text-sm font-bold uppercase text-gray-500 mb-3">📦 Total geral · ${freteLoads.length} cargas</h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div class="bg-gray-50 p-3 rounded-lg border border-gray-200"><span class="text-xs text-gray-400 block uppercase font-bold">Peso total das cargas</span><span class="text-xl font-bold text-gray-800">${fmtKgBR(w)}</span></div>
                    <div class="bg-gray-50 p-3 rounded-lg border border-gray-200"><span class="text-xs text-gray-400 block uppercase font-bold">Frete total distribuído</span><span class="text-xl font-bold text-green-700">${fmtBRL(d)}</span></div>
                </div>`;
        }

        function renderLoadHTML(load, li) {
            const id = load.id;
            const cityOptionsFor = (selected) => {
                let o = '<option value="">Sem Município...</option>';
                freteCities.forEach(c => { o += `<option value="${escHtml(c.name)}" ${c.name === selected ? 'selected' : ''}>${escHtml(c.name)}</option>`; });
                return o;
            };
            let newCityOptions = '<option value="" disabled selected>Selecione o Município...</option>';
            freteCities.forEach(c => { newCityOptions += `<option value="${escHtml(c.name)}">${escHtml(c.name)}</option>`; });

            const rows = load.notes.map((note, index) => `
                <tr data-note-row class="hover:bg-gray-50 border-b border-gray-100 ${note.colId ? 'bg-blue-50' : ''}">
                    <td class="p-2 text-center text-gray-400 hover:text-blue-600 cursor-grab select-none" style="touch-action:none;width:28px" title="Arraste para mudar a ordem" onpointerdown="startRowDrag(event, '${id}', ${index})">⋮⋮</td>
                    <td class="p-2"><input type="text" value="${escHtml(note.number)}" onchange="updateNoteField('${id}', ${index}, 'number', this.value)" class="w-full bg-transparent border border-transparent hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded p-1 font-semibold text-gray-700 outline-none transition" placeholder="S/N"></td>
                    <td class="p-2"><input type="text" value="${escHtml(note.place)}" onchange="updateNoteField('${id}', ${index}, 'place', this.value)" class="w-full bg-transparent border border-transparent hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded p-1 text-gray-600 outline-none transition" placeholder="Local/Nome"></td>
                    <td class="p-2"><input type="number" step="any" value="${note.weight}" onchange="updateNoteField('${id}', ${index}, 'weight', this.value)" class="w-full bg-transparent border border-transparent hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded p-1 text-gray-600 outline-none transition" placeholder="0"></td>
                    <td id="v-${id}-${index}" class="p-3 text-right font-bold text-green-700 whitespace-nowrap">R$ 0,00</td>
                    <td class="p-2"><select onchange="updateNoteField('${id}', ${index}, 'city', this.value)" class="w-full bg-transparent border border-transparent hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded p-1 font-medium text-blue-800 outline-none transition cursor-pointer">${cityOptionsFor(note.city)}</select></td>
                    <td class="p-3 text-center"><button onclick="removeFreteNote('${id}', ${index})" class="text-red-500 hover:text-red-700 font-medium transition">Remover</button></td>
                </tr>`).join('');

            const enter = `onkeydown="if(event.key==='Enter'){addInlineFreteNote('${id}')}"`;

            return `
            <section id="load-${id}" class="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-6">
                <div class="flex items-center justify-between">
                    <h2 class="text-lg font-bold text-blue-800 flex items-center gap-2"><span>🚛</span> Carga ${li + 1}</h2>
                    ${freteLoads.length > 1 ? `<button onclick="removeLoad('${id}')" class="text-red-500 hover:text-red-700 text-sm font-medium transition">✕ Remover carga</button>` : ''}
                </div>

                <div class="grid grid-cols-1 md:grid-cols-4 gap-4 items-center bg-gray-50 p-4 rounded-xl border border-gray-100">
                    <div class="relative">
                        <label class="block text-xs font-bold uppercase text-gray-500 mb-1.5">🔖 Placa</label>
                        <input type="text" id="plate-${id}" value="${escHtml(load.plate)}" placeholder="Digite ou escolha" autocomplete="off" maxlength="12"
                            class="w-full uppercase text-sm font-semibold border border-gray-300 rounded-lg p-2 bg-white outline-none focus:border-blue-500"
                            onfocus="openPlateList('${id}')" onclick="openPlateList('${id}')" oninput="renderPlateList('${id}')"
                            onchange="commitPlate('${id}', this.value)" onblur="closePlateList('${id}')" onkeydown="plateKeydown(event, '${id}')">
                        <div id="plateList-${id}" onmousedown="event.preventDefault()" class="hidden absolute z-20 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg"></div>
                    </div>
                    <div>
                        <label class="block text-xs font-bold uppercase text-gray-500 mb-1.5">🚛 Tipo de Carreta</label>
                        <div class="grid grid-cols-2 gap-2">
                            <label class="border bg-white p-2 rounded-lg text-center cursor-pointer block hover:bg-gray-50 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 text-sm shadow-sm">
                                <input type="radio" name="carreta-${id}" value="p28" ${load.carreta !== 'p24' ? 'checked' : ''} onchange="setLoadCarreta('${id}', 'p28')" class="hidden">
                                <span class="block font-semibold text-gray-800">28 Paletes</span>
                            </label>
                            <label class="border bg-white p-2 rounded-lg text-center cursor-pointer block hover:bg-gray-50 has-[:checked]:border-blue-600 has-[:checked]:bg-blue-50 text-sm shadow-sm">
                                <input type="radio" name="carreta-${id}" value="p24" ${load.carreta === 'p24' ? 'checked' : ''} onchange="setLoadCarreta('${id}', 'p24')" class="hidden">
                                <span class="block font-semibold text-gray-800">24 Paletes</span>
                            </label>
                        </div>
                    </div>
                    <div class="bg-white p-3 rounded-lg border border-gray-200 shadow-sm h-full flex flex-col justify-center">
                        <span class="text-xs text-gray-400 block uppercase font-bold">Peso Total Carga</span>
                        <span id="w-${id}" class="text-xl font-bold text-gray-800">0 KG</span>
                    </div>
                    <div class="bg-white p-3 rounded-lg border border-gray-200 shadow-sm h-full flex flex-col justify-center">
                        <span class="text-xs text-gray-400 block uppercase font-bold">Total Distribuído</span>
                        <span id="d-${id}" class="text-xl font-bold text-green-700">R$ 0,00</span>
                    </div>
                </div>

                <div>
                    <h3 class="text-base font-semibold text-gray-800 mb-3 flex items-center gap-2"><span>📊</span> Notas Fiscais e Detalhamento da Viagem</h3>
                    <div class="overflow-x-auto">
                        <table class="w-full text-sm text-left text-gray-600">
                            <thead class="text-xs uppercase bg-gray-100 text-gray-700 border-b">
                                <tr>
                                    <th class="p-3 w-8"></th>
                                    <th class="p-3 w-1/6">Nota</th>
                                    <th class="p-3 w-1/4">Lugar / Cliente</th>
                                    <th class="p-3 w-1/6">Peso (KG)</th>
                                    <th class="p-3 text-right w-1/6">Valor do Frete</th>
                                    <th class="p-3 w-1/4">Município Origem</th>
                                    <th class="p-3 text-center w-24">Ações</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-100">
                                ${rows}
                                <tr class="bg-blue-50/40 border-t-2 border-blue-100">
                                    <td></td>
                                    <td class="p-2"><input type="text" id="inlineNumber-${id}" placeholder="Nº Nota" ${enter} class="w-full bg-white border border-gray-300 rounded p-1.5 font-semibold outline-none"></td>
                                    <td class="p-2"><input type="text" id="inlinePlace-${id}" placeholder="Cliente/Local" ${enter} class="w-full bg-white border border-gray-300 rounded p-1.5 outline-none"></td>
                                    <td class="p-2"><input type="number" id="inlineWeight-${id}" step="any" placeholder="Ex: 1500" ${enter} class="w-full bg-white border border-gray-300 rounded p-1.5 outline-none"></td>
                                    <td class="p-3 text-right text-gray-400 font-mono text-xs italic align-middle">-</td>
                                    <td class="p-2"><select id="inlineCity-${id}" class="w-full bg-white border border-gray-300 rounded p-1.5 font-medium outline-none cursor-pointer">${newCityOptions}</select></td>
                                    <td class="p-2 text-center align-middle"><button onclick="addInlineFreteNote('${id}')" class="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-1.5 px-3 rounded-lg text-xs transition whitespace-nowrap">+ Incluir</button></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>`;
        }

        function renderLoads() {
            const container = document.getElementById('loadsContainer');
            if (!container) return;
            container.innerHTML = freteLoads.map((load, li) => renderLoadHTML(load, li)).join('');
            freteLoads.forEach(l => refreshLoadValues(l.id));
            refreshGrandTotal();
        }

        function calculateFrete() { renderLoads(); } // compatibilidade com o código da Matriz


        // ==========================================
        // APP 2: MATRIZ LÓGICA & PERSISTÊNCIA
        // ==========================================
        const matrizAlturaMin = 40; 
        const matrizDegrau = 35;           
        let matrizColunaAlvo = null;

        function matrizInit() { loadMatrizState(); }

        // Salvar tudo da Matriz no LocalStorage
        function saveMatrizState() {
            const data = { colunas: [], linhas: [] };
            
            document.querySelectorAll('#linhaTitulos th[id]').forEach(th => {
                const id = th.id;
                const title = th.querySelector('.editable-text').value;
                const extra = matrizColunasExtra[id] || { nome: '', nf: '', kg: '', includeFrete: false, legendas: [] };
                data.colunas.push({ id, title, ...extra });
            });

            document.querySelectorAll('#corpoMatriz tr').forEach((tr, index) => {
                const rowId = tr.id || ('row_' + Date.now() + '_' + index); tr.id = rowId;
                const titulo = tr.querySelector('.row-title').innerText;
                const cells = {};
                tr.querySelectorAll('.check-cell .tri-check').forEach((check, colIndex) => {
                    cells[data.colunas[colIndex].id] = check.getAttribute('data-state');
                });
                data.linhas.push({ id: rowId, titulo, cells });
            });

            localStorage.setItem('matriz_data', JSON.stringify(data));
        }

        // Carregar Matriz do LocalStorage
        function loadMatrizState() {
            const saved = localStorage.getItem('matriz_data');
            const data = saved ? JSON.parse(saved) : null;
            
            document.querySelectorAll('#linhaTitulos th[id]').forEach(e => e.remove());
            document.getElementById('corpoMatriz').innerHTML = '';
            matrizColunasExtra = {};

            if (!data || (data.colunas.length === 0 && data.linhas.length === 0)) {
                matrizAdicionarLinhaCustom("Seguro"); matrizAdicionarLinhaCustom("Romaneio");
                matrizAdicionarLinhaCustom("Nota de caixa"); matrizAdicionarLinhaCustom("Boleto");
                matrizAdicionarColuna(); matrizAdicionarColuna(); matrizAdicionarColuna();
                return;
            }

            data.colunas.forEach((col, index) => {
                matrizColunasExtra[col.id] = { nome: col.nome, nf: col.nf, kg: col.kg, includeFrete: col.includeFrete, legendas: col.legendas || [] };
                renderHeaderColumn(col.id, col.title);
            });

            data.linhas.forEach(linha => {
                const tr = document.createElement('tr'); tr.id = linha.id;
                let html = `<td class="row-title" contenteditable="true" onblur="saveMatrizState()">${linha.titulo}</td>`;
                data.colunas.forEach(col => {
                    const state = linha.cells[col.id] || 'blank';
                    let char = state === 'green' ? '\u2713' : (state === 'red' ? '\u2715' : '');
                    let cls = state === 'green' ? 'cell-green' : (state === 'red' ? 'cell-red' : '');
                    html += `<td class="check-cell ${cls}"><span class="tri-check" data-state="${state}" onclick="matrizCiclarEstado(this)">${char}</span></td>`;
                });
                html += `<td style="text-align: center;"><button class="btn-delete" onclick="matrizDeletarLinha(this)">✕</button></td>`;
                tr.innerHTML = html;
                document.getElementById('corpoMatriz').appendChild(tr);
            });

            matrizRenderEscadinha(); configHoverEvents();
        }

        function matrizZerarTudo() {
            if (confirm("⚠️ TEM CERTEZA? Isso vai apagar todas as colunas, linhas da matriz e remover os itens vinculados ao Frete.")) {
                localStorage.removeItem('matriz_data');
                freteLoads.forEach(l => { l.notes = l.notes.filter(n => !n.colId); }); 
                saveFreteNotesStorage(); calculateFrete();
                loadMatrizState(); // Recarrega vazio (padrão)
            }
        }

        function matrizCheckboxHTML() { return `<span class="tri-check" data-state="blank" onclick="matrizCiclarEstado(this)"></span>`; }

        function matrizRenderEscadinha() {
            const linhaTitulos = document.getElementById('linhaTitulos');
            const tabela = document.getElementById('matrizEscada');
            const totalColunasDados = linhaTitulos.cells.length - 2;
            if (totalColunasDados <= 0) return;

            const alturaMaxima = matrizAlturaMin + (totalColunasDados * matrizDegrau);
            tabela.style.marginTop = `${alturaMaxima + 20}px`;

            for (let i = 1; i <= totalColunasDados; i++) {
                const th = linhaTitulos.cells[i];
                const guia = th.querySelector('.line-guide');
                const branch = th.querySelector('.tree-branch');
                const calcAltura = matrizAlturaMin + ((totalColunasDados - i) * matrizDegrau);
                if(guia && branch){
                    guia.style.height = `${calcAltura}px`;
                    branch.style.top = `-${calcAltura}px`;
                }
            }
        }

        function renderHeaderColumn(idCol, title) {
            const linhaTitulos = document.getElementById('linhaTitulos');
            const numColuna = linhaTitulos.cells.length - 1;
            const novoTh = document.createElement('th'); novoTh.id = idCol;
            novoTh.innerHTML = `
                <div class="tree-branch">
                    <div class="line-guide" onclick="matrizAbrirModal('${idCol}')"></div>
                    <div class="title-container">
                        <input type="text" class="editable-text" value="${title || 'Carga ' + numColuna}" oninput="matrizAjustarInput(this); saveMatrizState()">
                        <span class="info-icon" onclick="matrizAbrirModal('${idCol}')">📝</span>
                    </div>
                </div>`;
            linhaTitulos.insertBefore(novoTh, linhaTitulos.cells[linhaTitulos.cells.length - 1]);
            setTimeout(() => matrizAjustarInput(novoTh.querySelector('.editable-text')), 10);
        }

        function matrizAdicionarColuna() {
            const idCol = 'col_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
            matrizColunasExtra[idCol] = { nome: '', nf: '', kg: '', includeFrete: false, legendas: [] };
            renderHeaderColumn(idCol, '');

            document.querySelectorAll('#corpoMatriz tr').forEach(linha => {
                const novaCelula = document.createElement('td'); novaCelula.className = 'check-cell';
                novaCelula.innerHTML = matrizCheckboxHTML();
                linha.insertBefore(novaCelula, linha.cells[linha.cells.length - 1]);
            });
            matrizRenderEscadinha(); configHoverEvents(); saveMatrizState();
        }

        function matrizAjustarInput(input) { input.style.width = Math.max(70, (input.value.length * 8)) + "px"; }

        function matrizAbrirModal(idCol) {
            matrizColunaAlvo = idCol;
            const nomeColuna = document.getElementById(idCol).querySelector('.editable-text').value;
            document.getElementById('modalTitle').innerText = `Configurar - ${nomeColuna}`;
            
            const extra = matrizColunasExtra[idCol] || { nome: '', nf: '', kg: '', includeFrete: false, legendas: [] };
            
            document.getElementById('modalNome').value = extra.nome || '';
            document.getElementById('modalNF').value = extra.nf || '';
            document.getElementById('modalKG').value = extra.kg || '';
            document.getElementById('modalIncluirFrete').checked = extra.includeFrete || false;
            
            const lista = document.getElementById('listaLegendas'); lista.innerHTML = '';
            if(!extra.legendas || extra.legendas.length === 0) matrizAdicionarCampoLegenda("");
            else extra.legendas.forEach(txt => matrizAdicionarCampoLegenda(txt));

            document.getElementById('modalLegenda').classList.add('active');
        }

        function matrizAdicionarCampoLegenda(valor = "") {
            const lista = document.getElementById('listaLegendas');
            const item = document.createElement('div'); item.className = 'legend-item';
            item.innerHTML = `<textarea placeholder="Digite a legenda..." rows="2">${valor}</textarea><button class="btn-remove-legend" onclick="matrizRemoverCampoLegenda(this)">✕</button>`;
            lista.appendChild(item); lista.scrollTop = lista.scrollHeight;
        }

        function matrizRemoverCampoLegenda(btn) { btn.closest('.legend-item').remove(); }
        function matrizFecharModal() { document.getElementById('modalLegenda').classList.remove('active'); matrizColunaAlvo = null; }

        function matrizSalvarEFecharModal() {
            if (!matrizColunaAlvo) return;
            const textos = []; document.querySelectorAll('#listaLegendas textarea').forEach(tx => { if (tx.value.trim() !== "") textos.push(tx.value); });
            
            const nome = document.getElementById('modalNome').value.trim();
            const nf = document.getElementById('modalNF').value.trim();
            const kg = document.getElementById('modalKG').value;
            const includeFrete = document.getElementById('modalIncluirFrete').checked;
            
            matrizColunasExtra[matrizColunaAlvo] = { nome, nf, kg, includeFrete, legendas: textos };
           

                    // Atualiza o título da coluna com o nome informado (localiza pelo id da coluna, sem depender do texto do título)
            if (nome) {
                const thAlvo = document.getElementById(matrizColunaAlvo);
                const inputTitulo = thAlvo ? thAlvo.querySelector('.editable-text') : null;
                if (inputTitulo) { inputTitulo.value = nome; matrizAjustarInput(inputTitulo); }
            }

            // INTEGRAÇÃO COM FRETE AUTOMÁTICA (a nota entra na Carga 1, ou continua na carga em que já estiver)
            const found = findNoteByColId(matrizColunaAlvo);
            if (includeFrete) {
                if (found) {
                    const n = found.load.notes[found.index];
                    n.number = nf; n.place = nome; n.weight = parseFloat(kg) || 0;
                } else {
                    freteLoads[0].notes.push({ colId: matrizColunaAlvo, city: 'Janaúba', number: nf, place: nome, weight: parseFloat(kg) || 0 });
                }
            } else if (found) {
                found.load.notes.splice(found.index, 1);
            }
            saveFreteLoads(); renderLoads();

saveMatrizState(); matrizFecharModal();
        }

        function matrizAdicionarLinhaCustom(nome) {
            const totalCols = document.getElementById('linhaTitulos').cells.length - 2;
            const novaLinha = document.createElement('tr');
            let html = `<td class="row-title" contenteditable="true" onblur="saveMatrizState()">${nome}</td>`;
            for (let i = 0; i < totalCols; i++) html += `<td class="check-cell">${matrizCheckboxHTML()}</td>`;
            html += `<td style="text-align: center;"><button class="btn-delete" onclick="matrizDeletarLinha(this)">✕</button></td>`;
            novaLinha.innerHTML = html;
            document.getElementById('corpoMatriz').appendChild(novaLinha);
        }

        function matrizAdicionarLinha() { matrizAdicionarLinhaCustom("Nova Linha"); saveMatrizState(); configHoverEvents(); }

        function matrizCiclarEstado(el) {
            const td = el.closest('td'); const estado = el.getAttribute('data-state');
            if (estado === 'blank') { el.setAttribute('data-state', 'green'); el.textContent = '\u2713'; td.classList.remove('cell-red'); td.classList.add('cell-green'); } 
            else if (estado === 'green') { el.setAttribute('data-state', 'red'); el.textContent = '\u2715'; td.classList.remove('cell-green'); td.classList.add('cell-red'); } 
            else { el.setAttribute('data-state', 'blank'); el.textContent = ''; td.classList.remove('cell-green', 'cell-red'); }
            saveMatrizState();
        }

        function matrizDeletarLinha(btn) { btn.closest('tr').remove(); saveMatrizState(); }

        // Eventos de Hover otimizados
        function configHoverEvents() {
            const colunas = document.querySelectorAll('#linhaTitulos th[id]');
            colunas.forEach((coluna) => {
                // Remove the old listener logic effectively by replacing clone
                const clone = coluna.cloneNode(true);
                coluna.parentNode.replaceChild(clone, coluna);
                
                const lineGuide = clone.querySelector('.line-guide');
                const contain   = clone.querySelector('.title-container');
                
                if (lineGuide) {
                    const celulasDoCorpo = document.querySelectorAll(`#corpoMatriz td:nth-child(${clone.cellIndex + 1})`);
                    const elementosDaColuna = [clone, ...celulasDoCorpo];
                    
                    elementosDaColuna.forEach(el => {
                        el.addEventListener('mouseenter', () => {
                            lineGuide.style.borderTopColor = '#407dd9'; lineGuide.style.borderLeftColor = '#407dd9';
                            lineGuide.style.boxShadow = '-10px -9px 13px -7px rgba(0, 0, 0, 0.3), inset 7px 5px 14px -7px rgba(0, 0, 0, 0.3)';
                            lineGuide.style.setProperty('--matriz-line', '#407dd9');
                            contain.style.boxShadow = 'rgba(0, 85, 255, 0.3) 3px -3px 9px 2px';
                        });
                        el.addEventListener('mouseleave', () => {
                            lineGuide.style.borderTopColor = ''; lineGuide.style.borderLeftColor = '';
                            lineGuide.style.boxShadow = ''; lineGuide.style.setProperty('--matriz-line', '');
                            contain.style.boxShadow = '';
                        });
                    }); 
                }
            });
        }

        // ==========================================
        // INICIALIZADOR MESTRE DO ARQUIVO
        // ==========================================
        window.onload = function() {
            initFrete();
            matrizInit();
            switchApp('frete'); 
        };
   
      // =========================================
      //  APP 3: CONFERÊNCIA DE CARGA (isolado em IIFE)
     //  =========================================
 
(function () {
  'use strict';

  var STORAGE_KEY = 'conferencias-de-frutas-v2';
  var PRODUTOS = ['PRATA 1A', 'PRATA 2A', 'NANICA', 'PRATA ORG', 'NANICA ORG', 'MAÇÃ', 'MAÇÃ ORG', 'OUTRAS'];

  var state = {
    conferences: [],
    view: 'list',
    activeId: null,
    newFormOpen: false,
    newNotaFormOpen: false
  };
  var saveTimer = null;

  /* ---------- ícones (SVG inline) ---------- */
  var ICONS = {
    trash: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>',
    plus: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
    chevronleft: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>',
    scale: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"></path><path d="M5 7h14"></path><path d="M5 7l-3 7a3.5 3.5 0 0 0 7 0z"></path><path d="M19 7l-3 7a3.5 3.5 0 0 0 7 0z"></path><path d="M8 21h8"></path></svg>',
    check: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>',
    alert: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>',
    package: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8l-9-5-9 5 9 5 9-5z"></path><path d="M3 8v8l9 5 9-5V8"></path><path d="M12 13v8"></path></svg>',
    cloudoff: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6"></path><path d="M5 5L2 2"></path><path d="M2 2l20 20"></path><path d="M4.11 5.11A7.001 7.001 0 0 0 4 19h13"></path></svg>',
    calc: '<svg viewBox="0 0 24 24" width="SZ" height="SZ" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"></rect><line x1="8" y1="6" x2="16" y2="6"></line><line x1="8" y1="10" x2="8" y2="10.01"></line><line x1="12" y1="10" x2="12" y2="10.01"></line><line x1="16" y1="10" x2="16" y2="14"></line><line x1="8" y1="14" x2="8" y2="14.01"></line><line x1="12" y1="14" x2="12" y2="14.01"></line><line x1="8" y1="18" x2="12" y2="18"></line><line x1="16" y1="18" x2="16" y2="18.01"></line></svg>'
  };
  function icon(name, size) {
    var s = String(size || 16);
    return (ICONS[name] || '').split('SZ').join(s);
  }

  /* ---------- helpers ---------- */
  function uid(prefix) { return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
  function escapeHtml(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function parseNum(v) {
    if (v === '' || v === null || v === undefined) return 0;
    var n = Number(String(v).trim().replace(',', '.'));
    return isNaN(n) ? 0 : n;
  }
  function formatKg(n) {
    var v = Number(n) || 0;
    return v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  function todayISO() { return new Date().toISOString().slice(0, 10); }
  function formatDateBR(iso) {
    if (!iso) return '—';
    var parts = iso.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function computeTotals(conf) {
    var map = {};
    function ensure(key) {
      if (!map[key]) map[key] = { produto: key, totalNota: 0, totalConferencia: 0, totalRequisicao: 0 };
      return map[key];
    }
    conf.notas.forEach(function (n) {
      n.itens.forEach(function (it) {
        ensure(it.produto || 'OUTRAS').totalNota += parseNum(it.qtdNota);
      });
    });
    conf.pesagens.forEach(function (p) {
      var bucket = ensure(p.produto || 'OUTRAS');
      bucket.totalConferencia += parseNum(p.caixas) * parseNum(p.pesoCaixa);
      if (p.conferida) bucket.totalRequisicao += parseNum(p.caixas) * parseNum(p.pesoCaixa);
    });
    var out = Object.keys(map).map(function (k) {
      var r = map[k];
      return { produto: r.produto, totalNota: r.totalNota, totalConferencia: r.totalConferencia, totalRequisicao: r.totalRequisicao, diff: r.totalConferencia - r.totalNota };
    });
    out.sort(function (a, b) { return a.produto.localeCompare(b.produto, 'pt-BR'); });
    return out;
  }
  function grandTotals(conf) {
    var totals = computeTotals(conf);
    var gn = 0, gc = 0, gr = 0;
    totals.forEach(function (t) { gn += t.totalNota; gc += t.totalConferencia; gr += t.totalRequisicao; });
    return { nota: gn, conferencia: gc, requisicao: gr, diff: gc - gn };
  }
  function conferenceStatus(conf) {
    var totals = computeTotals(conf);
    if (totals.length === 0) return 'vazio';
    return totals.some(function (t) { return Math.abs(t.diff) > 0.001; }) ? 'diverge' : 'ok';
  }
  /* ---------- calculadora mini ---------- */
  var calcState = { display: '0', stored: null, operator: null, justCalculated: false, targetEl: null };

  function calcButtonsHTML() {
    return '' +
      '<div class="fcf-calc-display" id="calc-display">0</div>' +
      '<div class="fcf-calc-grid">' +
      '<button type="button" class="fcf-calc-key fcf-calc-op" data-calc="C">C</button>' +
      '<button type="button" class="fcf-calc-key fcf-calc-op" data-calc="back">⌫</button>' +
      '<button type="button" class="fcf-calc-key fcf-calc-op" data-calc="%">%</button>' +
      '<button type="button" class="fcf-calc-key fcf-calc-op" data-calc="/">÷</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="7">7</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="8">8</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="9">9</button>' +
      '<button type="button" class="fcf-calc-key fcf-calc-op" data-calc="*">×</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="4">4</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="5">5</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="6">6</button>' +
      '<button type="button" class="fcf-calc-key fcf-calc-op" data-calc="-">−</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="1">1</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="2">2</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="3">3</button>' +
      '<button type="button" class="fcf-calc-key fcf-calc-op" data-calc="+">+</button>' +
      '<button type="button" class="fcf-calc-key" data-calc="0" style="grid-column:span 2;">0</button>' +
      '<button type="button" class="fcf-calc-key" data-calc=".">.</button>' +
      '<button type="button" class="fcf-calc-key fcf-calc-op fcf-calc-eq" data-calc="=">=</button>' +
      '</div>' +
      '<button type="button" class="fcf-btn fcf-btn-primary fcf-calc-use" id="calc-use">Usar valor</button>';
  }
  function calcUpdateDisplay() {
    var d = document.getElementById('calc-display');
    if (d) d.textContent = calcState.display;
  }
  function calcReset() {
    calcState.display = '0'; calcState.stored = null; calcState.operator = null; calcState.justCalculated = false;
  }
  function calcInputDigit(d) {
    if (calcState.justCalculated) { calcState.display = '0'; calcState.justCalculated = false; }
    calcState.display = (calcState.display === '0') ? d : calcState.display + d;
  }
  function calcInputDot() {
    if (calcState.justCalculated) { calcState.display = '0'; calcState.justCalculated = false; }
    if (calcState.display.indexOf('.') === -1) calcState.display += '.';
  }
  function calcBackspace() {
    calcState.display = calcState.display.length <= 1 ? '0' : calcState.display.slice(0, -1);
  }
  function calcPercent() {
    calcState.display = calcFormatResult((parseFloat(calcState.display) || 0) / 100);
  }
  function calcCompute(a, b, op) {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (op === '/') return b === 0 ? 0 : a / b;
    return b;
  }
  function calcFormatResult(n) {
    return String(Math.round(n * 1e6) / 1e6);
  }
  function calcApplyOperator(op) {
    var current = parseFloat(calcState.display) || 0;
    if (calcState.stored === null) {
      calcState.stored = current;
    } else if (!calcState.justCalculated) {
      calcState.stored = calcCompute(calcState.stored, current, calcState.operator);
      calcState.display = calcFormatResult(calcState.stored);
    }
    calcState.operator = op;
    calcState.justCalculated = false;
    calcState.display = '0';
  }
  function calcEquals() {
    if (calcState.operator === null || calcState.stored === null) return;
    var current = parseFloat(calcState.display) || 0;
    calcState.display = calcFormatResult(calcCompute(calcState.stored, current, calcState.operator));
    calcState.stored = null; calcState.operator = null; calcState.justCalculated = true;
  }
  function openCalc(triggerEl, targetInput) {
    var pop = document.getElementById('calc-popover');
    calcReset();
    calcState.targetEl = targetInput;
    var startVal = targetInput.value;
    if (startVal !== '' && !isNaN(parseNum(startVal))) calcState.display = String(parseNum(startVal));
    pop.innerHTML = calcButtonsHTML();
    calcUpdateDisplay();
    pop.classList.remove('fcf-hidden');
    positionCalc(pop, triggerEl);
  }
  function closeCalc() {
    var pop = document.getElementById('calc-popover');
    pop.classList.add('fcf-hidden');
    pop.innerHTML = '';
    calcState.targetEl = null;
  }
  function positionCalc(pop, triggerEl) {
    var rect = triggerEl.getBoundingClientRect();
    var popW = 196, popH = 300;
    var left = rect.left, top = rect.bottom + 6;
    if (left + popW > window.innerWidth - 8) left = window.innerWidth - popW - 8;
    if (left < 8) left = 8;
    if (top + popH > window.innerHeight - 8) top = rect.top - popH - 6;
    if (top < 8) top = 8;
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }
  function onCalcClick(e) {
    e.stopPropagation();
    var btn = e.target.closest('[data-calc]');
    if (btn) {
      var key = btn.getAttribute('data-calc');
      if (key === 'C') calcReset();
      else if (key === 'back') calcBackspace();
      else if (key === '%') calcPercent();
      else if (key === '=') calcEquals();
      else if (key === '+' || key === '-' || key === '*' || key === '/') calcApplyOperator(key);
      else if (key === '.') calcInputDot();
      else calcInputDigit(key);
      calcUpdateDisplay();
      return;
    }
    if (e.target.id === 'calc-use' || e.target.closest('#calc-use')) {
      if (calcState.targetEl) {
        calcState.targetEl.value = calcState.display;
        calcState.targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        calcState.targetEl.focus();
      }
      closeCalc();
    }
  }

  function getActiveConf() { return state.conferences.find(function (c) { return c.id === state.activeId; }); }
  function getNota(conf, notaId) { return conf.notas.find(function (n) { return n.id === notaId; }); }
  function getItem(nota, itemId) { return nota.itens.find(function (it) { return it.id === itemId; }); }
  function getPesagem(conf, pesId) { return conf.pesagens.find(function (p) { return p.id === pesId; }); }

  /* ---------- persistência (localStorage do navegador) ---------- */
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      state.conferences = (parsed || []).map(function (c) {
        return {
          id: c.id, nome: c.nome, data: c.data,
          notas: (c.notas || []).map(function (n) {
            return { id: n.id, numero: n.numero, data: n.data, itens: (n.itens || []) };
          }),
          pesagens: c.pesagens || []
        };
      });
    } catch (e) { /* nenhum dado salvo ainda ou dado inválido */ }
  }
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.conferences));
      setIndicator('saved');
    } catch (e) {
      setIndicator('error');
    }
  }
  function scheduleSave() {
    setIndicator('saving');
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveState, 450);
  }
  function setIndicator(status) {
    var el = document.getElementById('save-indicator');
    if (!el) return;
    if (status === 'saving') { el.className = 'fcf-save-state'; el.innerHTML = 'Salvando…'; }
    else if (status === 'error') { el.className = 'fcf-save-state error'; el.innerHTML = icon('cloudoff', 13) + ' Falha ao salvar'; }
    else { el.className = 'fcf-save-state'; el.innerHTML = 'Salvo'; }
  }

  /* ---------- pequenas peças de render ---------- */
  function diffLabelHTML(diff) {
    if (Math.abs(diff) < 0.001) return '<span class="fcf-diff-label fcf-diff-ok">OK</span>';
    if (diff < 0) return '<span class="fcf-diff-label fcf-diff-falta">FALTA ' + formatKg(Math.abs(diff)) + ' kg</span>';
    return '<span class="fcf-diff-label fcf-diff-sobra">SOBRA ' + formatKg(diff) + ' kg</span>';
  }
  function balanceHTML(diff, base) {
    var denom = Math.max(Math.abs(base), 1);
    var ratio = Math.max(-1, Math.min(1, diff / denom));
    var offset = ratio * 34;
    var color = 'var(--accent)';
    if (diff < -0.001) color = 'var(--danger)';
    else if (diff > 0.001) color = 'var(--amber)';
    return '<div class="fcf-balance-track"><div class="fcf-balance-mid"></div>' +
      '<div class="fcf-balance-marker" style="left:calc(50% + ' + offset + 'px);background:' + color + ';"></div></div>';
  }
  function chipHTML(status) {
    if (status === 'ok') return '<span class="fcf-chip fcf-chip-ok">' + icon('check', 12) + ' Confere</span>';
    if (status === 'diverge') return '<span class="fcf-chip fcf-chip-diverge">' + icon('alert', 12) + ' Divergência</span>';
    return '<span class="fcf-chip fcf-chip-vazio">Sem itens</span>';
  }
  function produtoOptionsHTML() {
    var options = '';
    for (var i = 0; i < PRODUTOS.length; i++) options += '<option value="' + PRODUTOS[i] + '">' + PRODUTOS[i] + '</option>';
    return options;
  }

  /* ---------- painel geral ---------- */
  function renderListHTML() {
    var confs = state.conferences;
    var count = confs.length;
    var html = '<div class="fcf-main">';
    html += '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">';
    html += '<div><div style="font-family:\'Fraunces\',serif;font-size:20px;font-weight:600;">Painel geral</div>';
    html += '<div style="font-size:13px;color:var(--ink-soft);margin-top:2px;">' + count + (count === 1 ? ' conferência registrada' : ' conferências registradas') + '</div></div>';
    if (!state.newFormOpen) {
      html += '<button class="fcf-btn fcf-btn-primary" data-action="show-new-conf-form">' + icon('plus', 15) + ' Nova conferência</button>';
    }
    html += '</div>';

    if (state.newFormOpen) {
      html += '<div class="fcf-new-form">';
      html += '<input class="fcf-input" id="new-conf-name" placeholder="Conferência ' + String(count + 1).padStart(2, '0') + '">';
      html += '<button class="fcf-btn fcf-btn-primary" data-action="create-conference">Criar</button>';
      html += '<button class="fcf-btn fcf-btn-ghost" data-action="cancel-new-conf">Cancelar</button>';
      html += '</div>';
    }

    if (count === 0) {
      html += '<div class="fcf-empty">' + icon('package', 30) + '<h3>Nenhuma conferência ainda</h3><div>Crie a primeira para começar a lançar as notas.</div></div>';
    } else {
      html += '<div class="fcf-grid">';
      var list = confs.slice().reverse();
      for (var i = 0; i < list.length; i++) html += renderConfCardHTML(list[i]);
      html += '</div>';
      html += '<div style="margin-top:36px;text-align:center;"><button class="fcf-btn fcf-btn-ghost fcf-btn-sm" data-action="clear-all" style="color:var(--ink-faint);">Apagar todos os dados</button></div>';
    }
    html += '</div>';
    return html;
  }
  function renderConfCardHTML(c) {
    var status = conferenceStatus(c);
    return '<div class="fcf-conf-card" data-action="open-conference" data-id="' + c.id + '">' +
      '<button class="fcf-icon-btn" data-action="delete-conference" data-id="' + c.id + '" aria-label="Excluir conferência">' + icon('trash', 14) + '</button>' +
      '<div class="fcf-conf-name">' + escapeHtml(c.nome) + '</div>' +
      '<div class="fcf-conf-date">' + formatDateBR(c.data) + '</div>' +
      '<div class="fcf-conf-meta"><span class="fcf-notas-count">' + c.notas.length + (c.notas.length === 1 ? ' nota' : ' notas') + ' · ' + c.pesagens.length + (c.pesagens.length === 1 ? ' pesagem' : ' pesagens') + '</span>' + chipHTML(status) + '</div>' +
      '</div>';
  }

  /* ---------- detalhe da conferência ---------- */
  function renderDetailHTML() {
    var conf = getActiveConf();
    if (!conf) { state.view = 'list'; return renderListHTML(); }
    var html = '<div class="fcf-main">';
    html += '<button class="fcf-back" data-action="back">' + icon('chevronleft', 16) + ' Painel geral</button>';
    html += '<div class="fcf-detail-header">';
    html += '<div style="flex:1;min-width:240px;">';
    html += '<input class="fcf-name-input" data-field="conf-nome" value="' + escapeHtml(conf.nome) + '">';
    html += '<div style="margin-top:4px;"><input class="fcf-date-input" type="date" data-field="conf-data" value="' + escapeHtml(conf.data) + '"></div>';
    html += '</div>';
    html += '<button class="fcf-btn fcf-btn-danger fcf-btn-sm" data-action="delete-conference" data-id="' + conf.id + '">' + icon('trash', 13) + ' Excluir conferência</button>';
    html += '</div>';

    html += '<div class="fcf-section-title">' + icon('scale', 14) + ' Totais da conferência</div>';
    html += '<div id="totals-section">' + renderTotalsSectionHTML(conf) + '</div>';

    html += '<div class="fcf-two-col">';
    html += '<div>';
    html += '<div class="fcf-section-title">Notas (<span id="notas-count">' + conf.notas.length + '</span>)</div>';
    html += '<div id="add-nota-area">' + renderAddNotaFormHTML(conf) + '</div>';
    html += '<div id="notas-list" style="margin-top:14px;">' + renderNotasListHTML(conf) + '</div>';
    html += '</div>';
    html += '<div>';
    html += '<div class="fcf-section-title">Conferência (pesagens)</div>';
    html += '<div id="pesagens-area">' + renderPesagensSectionHTML(conf) + '</div>';
    html += '</div>';
    html += '</div>';

    html += '</div>';
    return html;
  }

  function renderResumoHTML(g) {
    var diffClass = Math.abs(g.diff) < 0.001 ? 'fcf-diff-ok' : (g.diff < 0 ? 'fcf-diff-falta' : 'fcf-diff-sobra');
    var diffText = (g.diff > 0.001 ? '+' : '') + formatKg(g.diff) + ' kg';
    return '<div class="fcf-resumo">' +
      '<div class="fcf-resumo-item"><div class="fcf-resumo-label">Total nota</div><div class="fcf-resumo-value">' + formatKg(g.nota) + ' kg</div></div>' +
      '<div class="fcf-resumo-item"><div class="fcf-resumo-label">Total conferência</div><div class="fcf-resumo-value">' + formatKg(g.conferencia) + ' kg</div></div>' +
      '<div class="fcf-resumo-item"><div class="fcf-resumo-label">Diferença geral</div><div class="fcf-resumo-value ' + diffClass + '">' + diffText + '</div></div>' +
      '<div class="fcf-resumo-item"><div class="fcf-resumo-label">Total conferida</div><div class="fcf-resumo-value">' + formatKg(g.requisicao) + ' kg</div></div>' +
      '</div>';
  }
  function renderTotalsSectionHTML(conf) {
    var totals = computeTotals(conf);
    var g = grandTotals(conf);
    var html = renderResumoHTML(g);
    if (totals.length === 0) {
      html += '<div class="fcf-empty-notas" style="margin-top:12px;">Adicione notas e pesagens para ver os totais por produto.</div>';
    } else {
      html += '<div class="fcf-table-wrap" style="margin-top:14px;"><table class="fcf-table"><thead><tr>' +
        '<th>Produto</th><th class="num">Nota (kg)</th><th class="num">Conferência (kg)</th><th class="num">Diferença</th><th>Balanço</th><th class="num">Conferida (kg)</th>' +
        '</tr></thead><tbody>';
      for (var i = 0; i < totals.length; i++) {
        var t = totals[i];
        html += '<tr><td>' + escapeHtml(t.produto) + '</td>' +
          '<td class="mono">' + formatKg(t.totalNota) + '</td>' +
          '<td class="mono">' + formatKg(t.totalConferencia) + '</td>' +
          '<td class="mono">' + diffLabelHTML(t.diff) + '</td>' +
          '<td>' + balanceHTML(t.diff, t.totalNota) + '</td>' +
          '<td class="mono">' + formatKg(t.totalRequisicao) + '</td></tr>';
      }
      html += '</tbody></table></div>';
    }
    return html;
  }

  /* ---------- notas (produto + peso declarado) ---------- */
  function renderAddNotaFormHTML(conf) {
    if (!state.newNotaFormOpen) {
      return '<button class="fcf-btn fcf-btn-ghost" data-action="show-new-nota-form">' + icon('plus', 14) + ' Nova nota</button>';
    }
    var placeholder = 'Nota ' + String(conf.notas.length + 1).padStart(2, '0');
    return '<div class="fcf-new-form">' +
      '<input class="fcf-input" id="new-nota-numero" placeholder="' + placeholder + '">' +
      '<button class="fcf-btn fcf-btn-primary" data-action="create-nota">Adicionar</button>' +
      '<button class="fcf-btn fcf-btn-ghost" data-action="cancel-new-nota">Cancelar</button>' +
      '</div>';
  }
  function renderNotasListHTML(conf) {
    if (conf.notas.length === 0) return '<div class="fcf-empty-notas">Nenhuma nota lançada ainda nesta conferência.</div>';
    var list = conf.notas.slice().reverse();
    var html = '';
    for (var i = 0; i < list.length; i++) html += '<div class="fcf-nota-card" id="nota-card-' + list[i].id + '">' + renderNotaCardInnerHTML(list[i]) + '</div>';
    return html;
  }
  function renderNotaCardInnerHTML(nota) {
    var html = '<div class="fcf-nota-header">';
    html += '<input class="fcf-input" style="font-weight:600;max-width:150px;" data-field="nota-numero" data-nota-id="' + nota.id + '" value="' + escapeHtml(nota.numero) + '">';
    html += '<input class="fcf-input fcf-input-mono" type="date" data-field="nota-data" data-nota-id="' + nota.id + '" value="' + escapeHtml(nota.data) + '">';
    html += '<button class="fcf-icon-btn" style="margin-left:auto;" data-action="delete-nota" data-nota-id="' + nota.id + '" aria-label="Excluir nota">' + icon('trash', 14) + '</button>';
    html += '</div><div class="fcf-nota-body">';
    if (nota.itens.length > 0) {
      html += '<div class="fcf-table-wrap" style="margin-bottom:12px;"><table class="fcf-table"><thead><tr>' +
        '<th>Produto</th><th class="num">Nota (kg)</th><th></th>' +
        '</tr></thead><tbody>';
      for (var i = 0; i < nota.itens.length; i++) html += renderItemRowHTML(nota.id, nota.itens[i]);
      html += '</tbody></table></div>';
    }
    html += renderAddItemFormHTML(nota.id);
    html += '</div>';
    return html;
  }
  function renderItemRowHTML(notaId, item) {
    return '<tr>' +
      '<td>' + escapeHtml(item.produto) + '</td>' +
      '<td class="mono"><span class="fcf-qty-wrap"><input class="fcf-input fcf-input-mono fcf-qty-input" data-field="item-qtd" data-nota-id="' + notaId + '" data-item-id="' + item.id + '" value="' + escapeHtml(item.qtdNota) + '">' +
      '<button type="button" class="fcf-calc-trigger" data-action="open-calc" title="Calculadora">' + icon('calc', 12) + '</button></span></td>' +
      '<td><button class="fcf-icon-btn" data-action="delete-item" data-nota-id="' + notaId + '" data-item-id="' + item.id + '" aria-label="Remover item">' + icon('trash', 13) + '</button></td>' +
      '</tr>';
  }
  function renderAddItemFormHTML(notaId) {
    return '<div class="fcf-add-row" data-add-item-row data-nota-id="' + notaId + '">' +
      '<select class="fcf-input" data-role="add-item-produto" data-nota-id="' + notaId + '">' + produtoOptionsHTML() + '</select>' +
      '<input class="fcf-input fcf-hidden" data-role="add-item-custom" data-nota-id="' + notaId + '" placeholder="Nome do produto">' +
      '<span class="fcf-qty-wrap"><input class="fcf-input fcf-input-mono fcf-qty-input" data-role="add-item-qtd" data-nota-id="' + notaId + '" placeholder="Qtd (kg)" inputmode="decimal">' +
      '<button type="button" class="fcf-calc-trigger" data-action="open-calc" title="Calculadora">' + icon('calc', 12) + '</button></span>' +
      '<button class="fcf-btn fcf-btn-primary fcf-btn-sm" data-action="add-item" data-nota-id="' + notaId + '">' + icon('plus', 14) + ' Adicionar</button>' +
      '</div>';
  }

  /* ---------- pesagens (caixas x peso da caixa) ---------- */
  function renderPesagensSectionHTML(conf) {
    var html = '';
    if (conf.pesagens.length > 0) {
      html += '<div class="fcf-table-wrap" style="margin-bottom:12px;"><table class="fcf-table"><thead><tr>' +
        '<th>Produto</th><th class="num">Caixas</th><th class="num">Peso cx (kg)</th><th class="num">Total (kg)</th><th></th><th style="text-align:center;">Conferida</th>' +
        '</tr></thead><tbody>';
      var list = conf.pesagens.slice().reverse();
      for (var i = 0; i < list.length; i++) html += renderPesagemRowHTML(list[i]);
      html += '</tbody></table></div>';
    }
    html += renderAddPesagemFormHTML();
    return html;
  }
  function renderPesagemRowHTML(p) {
    var total = parseNum(p.caixas) * parseNum(p.pesoCaixa);
    var conferida = !!p.conferida;
    return '<tr>' +
      '<td>' + escapeHtml(p.produto) + '</td>' +
      '<td class="mono"><input class="fcf-input fcf-input-mono fcf-qty-input" data-field="pes-caixas" data-pesagem-id="' + p.id + '" value="' + escapeHtml(p.caixas) + '"></td>' +
      '<td class="mono"><input class="fcf-input fcf-input-mono fcf-qty-input" data-field="pes-peso" data-pesagem-id="' + p.id + '" value="' + escapeHtml(p.pesoCaixa) + '"></td>' +
      '<td class="mono total-cell">' + formatKg(total) + '</td>' +
      '<td><button class="fcf-icon-btn" data-action="delete-pesagem" data-pesagem-id="' + p.id + '" aria-label="Remover pesagem">' + icon('trash', 13) + '</button></td>' +
      '<td style="text-align:center;"><input type="checkbox" class="fcf-checkbox" data-field="pes-conferida" data-pesagem-id="' + p.id + '" title="Marcar como conferida" aria-label="Marcar como conferida"' + (conferida ? ' checked' : '') + '></td>' +
      '</tr>';
  }
  function renderAddPesagemFormHTML() {
    return '<div class="fcf-add-row" data-add-pesagem-row>' +
      '<select class="fcf-input" data-role="pesagem-produto">' + produtoOptionsHTML() + '</select>' +
      '<input class="fcf-input fcf-hidden" data-role="pesagem-custom" placeholder="Nome do produto">' +
      '<input class="fcf-input fcf-input-mono fcf-qty-input" data-role="pesagem-caixas" placeholder="Caixas" inputmode="decimal">' +
      '<input class="fcf-input fcf-input-mono fcf-qty-input" data-role="pesagem-peso" placeholder="Peso cx (kg)" inputmode="decimal">' +
      '<button class="fcf-btn fcf-btn-primary fcf-btn-sm" data-action="add-pesagem">' + icon('plus', 14) + ' Adicionar</button>' +
      '</div>';
  }

  /* ---------- render principal ---------- */
  function render() {
    var app = document.getElementById('app');
    var mainHtml = state.view === 'list' ? renderListHTML() : renderDetailHTML();
    app.innerHTML =
      '<div class="fcf-topbar">' +
      '<div class="fcf-brand"><div class="fcf-brand-mark">' + icon('scale', 18) + '</div>' +
      '<div><div class="fcf-title">Conferência de Carga</div><div class="fcf-subtitle">Nota × conferência, produto por produto</div></div></div>' +
      '<div class="fcf-save-state" id="save-indicator">Salvo</div>' +
      '</div>' + mainHtml +
      '<div class="fcf-footnote">Os dados ficam salvos neste navegador, neste computador — não são enviados a nenhum servidor.</div>';
  }

  /* ---------- eventos ---------- */
  function onClick(e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');

    if (action === 'open-conference') {
      state.activeId = el.getAttribute('data-id');
      state.view = 'detail';
      state.newNotaFormOpen = false;
      render();
    } else if (action === 'delete-conference') {
      e.stopPropagation();
      var id = el.getAttribute('data-id');
      if (!confirm('Excluir esta conferência e todos os dados dela? Essa ação não pode ser desfeita.')) return;
      state.conferences = state.conferences.filter(function (c) { return c.id !== id; });
      if (state.activeId === id) { state.view = 'list'; state.activeId = null; }
      saveState(); render();
    } else if (action === 'show-new-conf-form') {
      state.newFormOpen = true; render();
      var inp = document.getElementById('new-conf-name'); if (inp) inp.focus();
    } else if (action === 'cancel-new-conf') {
      state.newFormOpen = false; render();
    } else if (action === 'create-conference') {
      var nameInput = document.getElementById('new-conf-name');
      var name = nameInput ? nameInput.value.trim() : '';
      var nome = name || ('Conferência ' + String(state.conferences.length + 1).padStart(2, '0'));
      state.conferences.push({ id: uid('conf'), nome: nome, data: todayISO(), notas: [], pesagens: [] });
      state.newFormOpen = false;
      saveState(); render();
    } else if (action === 'clear-all') {
      if (!confirm('Apagar TODOS os dados de todas as conferências? Essa ação não pode ser desfeita.')) return;
      state.conferences = [];
      saveState(); render();
    } else if (action === 'back') {
      state.view = 'list'; state.activeId = null; state.newNotaFormOpen = false;
      render();
    } else if (action === 'show-new-nota-form') {
      state.newNotaFormOpen = true;
      var conf = getActiveConf();
      document.getElementById('add-nota-area').innerHTML = renderAddNotaFormHTML(conf);
      var ni = document.getElementById('new-nota-numero'); if (ni) ni.focus();
    } else if (action === 'cancel-new-nota') {
      state.newNotaFormOpen = false;
      var conf2 = getActiveConf();
      document.getElementById('add-nota-area').innerHTML = renderAddNotaFormHTML(conf2);
    } else if (action === 'create-nota') {
      var conf3 = getActiveConf();
      var numInput = document.getElementById('new-nota-numero');
      var numero = numInput ? numInput.value.trim() : '';
      var notaCount = conf3.notas.length + 1;
      conf3.notas.push({ id: uid('nota'), numero: numero || ('Nota ' + String(notaCount).padStart(2, '0')), data: todayISO(), itens: [] });
      state.newNotaFormOpen = false;
      saveState();
      document.getElementById('add-nota-area').innerHTML = renderAddNotaFormHTML(conf3);
      document.getElementById('notas-list').innerHTML = renderNotasListHTML(conf3);
      document.getElementById('totals-section').innerHTML = renderTotalsSectionHTML(conf3);
      var notasCountEl = document.getElementById('notas-count');
      if (notasCountEl) notasCountEl.textContent = conf3.notas.length;
    } else if (action === 'delete-nota') {
      if (!confirm('Excluir esta nota e todos os itens dela?')) return;
      var confN = getActiveConf();
      var notaId = el.getAttribute('data-nota-id');
      confN.notas = confN.notas.filter(function (n) { return n.id !== notaId; });
      saveState();
      document.getElementById('notas-list').innerHTML = renderNotasListHTML(confN);
      document.getElementById('totals-section').innerHTML = renderTotalsSectionHTML(confN);
      var notasCountElD = document.getElementById('notas-count');
      if (notasCountElD) notasCountElD.textContent = confN.notas.length;
    } else if (action === 'add-item') {
      var confI = getActiveConf();
      var notaIdI = el.getAttribute('data-nota-id');
      var notaI = getNota(confI, notaIdI);
      var row = el.closest('[data-add-item-row]');
      var produtoSel = row.querySelector('[data-role="add-item-produto"]');
      var customInp = row.querySelector('[data-role="add-item-custom"]');
      var qtdInp = row.querySelector('[data-role="add-item-qtd"]');
      var produto = produtoSel.value;
      var isOutras = produto === 'OUTRAS';
      var qtd = qtdInp.value;
      if (qtd === '') return;
      var label = isOutras ? ((customInp.value || '').trim().toUpperCase() || 'OUTRAS') : produto;
      notaI.itens.push({ id: uid('item'), produto: label, qtdNota: qtd });
      saveState();
      document.getElementById('nota-card-' + notaIdI).innerHTML = renderNotaCardInnerHTML(notaI);
      document.getElementById('totals-section').innerHTML = renderTotalsSectionHTML(confI);
      var freshItemSelect = document.querySelector('#nota-card-' + notaIdI + ' [data-role="add-item-produto"]');
      if (freshItemSelect) freshItemSelect.focus();
    } else if (action === 'delete-item') {
      var confD = getActiveConf();
      var notaIdD = el.getAttribute('data-nota-id');
      var itemIdD = el.getAttribute('data-item-id');
      var notaD = getNota(confD, notaIdD);
      notaD.itens = notaD.itens.filter(function (it) { return it.id !== itemIdD; });
      saveState();
      document.getElementById('nota-card-' + notaIdD).innerHTML = renderNotaCardInnerHTML(notaD);
      document.getElementById('totals-section').innerHTML = renderTotalsSectionHTML(confD);
    } else if (action === 'add-pesagem') {
      var confP = getActiveConf();
      var rowP = el.closest('[data-add-pesagem-row]');
      var produtoSelP = rowP.querySelector('[data-role="pesagem-produto"]');
      var customInpP = rowP.querySelector('[data-role="pesagem-custom"]');
      var caixasInp = rowP.querySelector('[data-role="pesagem-caixas"]');
      var pesoInp = rowP.querySelector('[data-role="pesagem-peso"]');
      var produtoP = produtoSelP.value;
      var isOutrasP = produtoP === 'OUTRAS';
      var caixas = caixasInp.value;
      var peso = pesoInp.value;
      if (caixas === '' && peso === '') return;
      var labelP = isOutrasP ? ((customInpP.value || '').trim().toUpperCase() || 'OUTRAS') : produtoP;
      confP.pesagens.push({ id: uid('pes'), produto: labelP, caixas: caixas, pesoCaixa: peso, conferida: false });
      saveState();
      document.getElementById('pesagens-area').innerHTML = renderPesagensSectionHTML(confP);
      document.getElementById('totals-section').innerHTML = renderTotalsSectionHTML(confP);
      var freshPesSelect = document.querySelector('#pesagens-area [data-role="pesagem-produto"]');
      if (freshPesSelect) freshPesSelect.focus();
    } else if (action === 'open-calc') {
      e.stopPropagation();
      var calcWrap = el.closest('.fcf-qty-wrap');
      var calcTarget = calcWrap ? calcWrap.querySelector('input') : null;
      if (!calcTarget) return;
      var calcPop = document.getElementById('calc-popover');
      if (!calcPop.classList.contains('fcf-hidden') && calcState.targetEl === calcTarget) closeCalc();
      else openCalc(el, calcTarget);
    } else if (action === 'delete-pesagem') {
      var confPD = getActiveConf();
      var pesId = el.getAttribute('data-pesagem-id');
      confPD.pesagens = confPD.pesagens.filter(function (p) { return p.id !== pesId; });
      saveState();
      document.getElementById('pesagens-area').innerHTML = renderPesagensSectionHTML(confPD);
      document.getElementById('totals-section').innerHTML = renderTotalsSectionHTML(confPD);
    }
  }

  function onChange(e) {
    var el = e.target;
    if (!el.matches) return;
    if (el.matches('[data-role="add-item-produto"]')) {
      var row = el.closest('[data-add-item-row]');
      var customInp = row.querySelector('[data-role="add-item-custom"]');
      if (el.value === 'OUTRAS') { customInp.classList.remove('fcf-hidden'); customInp.focus(); }
      else { customInp.classList.add('fcf-hidden'); customInp.value = ''; }
    } else if (el.matches('[data-role="pesagem-produto"]')) {
      var rowP = el.closest('[data-add-pesagem-row]');
      var customInpP = rowP.querySelector('[data-role="pesagem-custom"]');
      if (el.value === 'OUTRAS') { customInpP.classList.remove('fcf-hidden'); customInpP.focus(); }
      else { customInpP.classList.add('fcf-hidden'); customInpP.value = ''; }
    } else if (el.matches('[data-field="pes-conferida"]')) {
      var confC = getActiveConf();
      var pesC = getPesagem(confC, el.getAttribute('data-pesagem-id'));
      pesC.conferida = el.checked;
      var totalsSectionC = document.getElementById('totals-section');
      if (totalsSectionC) totalsSectionC.innerHTML = renderTotalsSectionHTML(confC);
      scheduleSave();
    }
  }

  function onInput(e) {
    var el = e.target;
    var field = el.getAttribute('data-field');
    if (!field) return;

    if (field === 'conf-nome') { getActiveConf().nome = el.value; scheduleSave(); }
    else if (field === 'conf-data') { getActiveConf().data = el.value; scheduleSave(); }
    else if (field === 'nota-numero') { getNota(getActiveConf(), el.getAttribute('data-nota-id')).numero = el.value; scheduleSave(); }
    else if (field === 'nota-data') { getNota(getActiveConf(), el.getAttribute('data-nota-id')).data = el.value; scheduleSave(); }
    else if (field === 'item-qtd') {
      var conf = getActiveConf();
      var nota = getNota(conf, el.getAttribute('data-nota-id'));
      var item = getItem(nota, el.getAttribute('data-item-id'));
      item.qtdNota = el.value;
      var totalsSection = document.getElementById('totals-section');
      if (totalsSection) totalsSection.innerHTML = renderTotalsSectionHTML(conf);
      scheduleSave();
    } else if (field === 'pes-caixas' || field === 'pes-peso') {
      var confP = getActiveConf();
      var pes = getPesagem(confP, el.getAttribute('data-pesagem-id'));
      if (field === 'pes-caixas') pes.caixas = el.value; else pes.pesoCaixa = el.value;

      var tr = el.closest('tr');
      var totalCell = tr.querySelector('.total-cell');
      totalCell.textContent = formatKg(parseNum(pes.caixas) * parseNum(pes.pesoCaixa));

      var totalsSectionP = document.getElementById('totals-section');
      if (totalsSectionP) totalsSectionP.innerHTML = renderTotalsSectionHTML(confP);
      scheduleSave();
    }
  }

  function onKeydown(e) {
    if (e.key !== 'Enter') return;
    var el = e.target;
    if (el.id === 'new-conf-name') { e.preventDefault(); var b1 = document.querySelector('[data-action="create-conference"]'); if (b1) b1.click(); }
    else if (el.id === 'new-nota-numero') { e.preventDefault(); var b2 = document.querySelector('[data-action="create-nota"]'); if (b2) b2.click(); }
    else if (el.getAttribute && el.getAttribute('data-role') && el.getAttribute('data-role').indexOf('add-item-') === 0) {
      e.preventDefault();
      var notaId = el.getAttribute('data-nota-id');
      var btn = document.querySelector('[data-action="add-item"][data-nota-id="' + notaId + '"]');
      if (btn) btn.click();
    } else if (el.getAttribute && el.getAttribute('data-role') && el.getAttribute('data-role').indexOf('pesagem-') === 0) {
      e.preventDefault();
      var btn2 = document.querySelector('[data-action="add-pesagem"]');
      if (btn2) btn2.click();
    }
  }

  /* ---------- init ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    loadState();
    render();
    var app = document.getElementById('app');
    app.addEventListener('click', onClick);
    app.addEventListener('input', onInput);
    app.addEventListener('change', onChange);
    app.addEventListener('keydown', onKeydown);

    var calcPop = document.createElement('div');
    calcPop.id = 'calc-popover';
    calcPop.className = 'fcf-calc-popover fcf-hidden';
    document.body.appendChild(calcPop);
    calcPop.addEventListener('click', onCalcClick);

    document.addEventListener('click', function (e) {
      var pop = document.getElementById('calc-popover');
      if (!pop || pop.classList.contains('fcf-hidden')) return;
      if (pop.contains(e.target)) return;
      if (e.target.closest && e.target.closest('[data-action="open-calc"]')) return;
      closeCalc();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        var pop = document.getElementById('calc-popover');
        if (pop && !pop.classList.contains('fcf-hidden')) closeCalc();
      }
    });
  });
})();

    
