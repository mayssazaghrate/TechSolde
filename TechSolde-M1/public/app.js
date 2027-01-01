const $ = (s) => document.querySelector(s)
const paths = {
  people:
    'M3 21v-2a6 6 0 0 1 6-6h1a6 6 0 0 1 6 6v2 M13 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 3q6 3 0 7 M18 14q4 1 4 7',
  box: 'M12 2 2 7v10l10 5 10-5V7L12 2 M2 7l10 5 10-5 M12 12v10 M7 5l10 5',
  tag: 'M3 3h9l10 10-9 9L3 12z M8 8h.1',
  list: 'M5 3h14v19l-4-2-3 2-3-2-4 2z M9 8h6 M9 13h6',
  card: 'M2 5H22V19H2z M2 10H22 M6 15h3',
  bell: 'M4 17q2-3 2-8a6 6 0 0 1 12 0q0 5 2 8z M10 21q2 2 4 0',
  shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5z M9 12l2 2 4-5',
  active: 'M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M3 21q0-8 9-7 M15 16l2 2 5-6',
  edit: 'M4 16 17 3l4 4L8 20l-5 1z M14 6l4 4',
  off: 'M12 2v10 M6 5a9 9 0 1 0 12 0',
  out: 'M10 3H3v18h7 M9 12h13l-5-5 M22 12l-5 5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  trash: 'M3 6h18 M9 3h6 M5 6l2 15h10l2-15 M10 10v7 M14 10v7',
}
const icon = (k) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const avatar = (u) =>
  `<b class="avatar c${u.id % 5}">${esc(
    u.name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase(),
  )}</b>`
$('nav').innerHTML = [
  'Utilisateurs et rôles',
  'Produits et catégories',
  'Promotions et coupons',
  'Commandes',
  'Paiements et panier',
  'Notifications et avis',
]
  .map(
    (s, i) =>
      `<button ${i ? 'disabled title="Service à venir"' : 'class="selected"'}>${icon(Object.keys(paths)[i])}${s}<small>M${i + 1}</small></button>`,
  )
  .join('')
$('#menu').onclick = () => $('aside').classList.toggle('open')
$('main').onclick = (e) => {
  if (e.target !== $('#menu')) $('aside').classList.remove('open')
}
$('#search').innerHTML =
  icon('search') + '<input type="search" aria-label="Rechercher">'
let me,
  users = [],
  roles = [],
  tab = 'users',
  page = 1,
  register = false,
  timer
const login = $('#login'),
  edit = $('#edit'),
  query = $('#search input'),
  status = $('#status')
function notify(message) {
  const alert = $('[role=alert]')
  alert.textContent = message
  alert.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (alert.hidden = true), 3500)
}
async function api(path, method = 'GET', data) {
  const r = await fetch('/api/' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + sessionStorage.token,
    },
    body: JSON.stringify(data),
  })
  const result = r.status === 204 ? null : await r.json()
  if (r.status === 401 && sessionStorage.token) logout()
  if (!r.ok) throw Error(result.error)
  return result
}
function logout() {
  sessionStorage.removeItem('token')
  location.replace('/login')
}
function profile() {
  $('#profile').innerHTML =
    avatar(me) +
    '<div>' +
    esc(me.name) +
    '<br><span>' +
    esc(me.role) +
    '</span></div><button title="Déconnexion">' +
    icon('out') +
    '</button>'
  $('#profile button').onclick = logout
}
async function refresh() {
  me = await api('auth/me')
  profile()
  $('aside').hidden = false
  $('header').hidden = false
  $('#auth').hidden = true
  if (me.roleId !== 1) {
    $('#client').hidden = false
    $('#client').innerHTML =
      '<h1>Bienvenue, ' +
      esc(me.name) +
      '</h1><p>' +
      esc(me.email) +
      ' · ' +
      esc(me.role) +
      '</p>La gestion des comptes est réservée aux administrateurs.'
    return
  }
  ;[users, roles] = await Promise.all([api('users'), api('roles')])
  $('#workspace').hidden = false
  $('#stats').innerHTML = [
    ['people', 'Total utilisateurs', users.length],
    ['active', 'Comptes actifs', users.filter((u) => u.active).length],
    ['shield', 'Rôles', roles.length],
  ]
    .map(
      ([k, label, n], i) =>
        `<div><b class="c${i + 1}">${icon(k)}</b><div>${label}<strong>${n}</strong></div></div>`,
    )
    .join('')
  render()
}
$('#switch').onclick = () => location.assign(register ? '/login' : '/register')
function showAuth() {
  register = location.pathname === '/register'
  $('#auth').hidden = false
  login.elements.password.autocomplete = register ? 'new-password' : 'current-password'
  login.reset()
  login.elements.name.parentElement.hidden = !register
  login.elements.name.required = register
  $('#login h1').textContent = register ? 'Inscription' : 'Connexion'
  document.title = 'TechSolde · ' + $('#login h1').textContent
  $('#login .primary').textContent = register
    ? 'Créer mon compte'
    : 'Se connecter'
  $('#switch').textContent = register
    ? 'Déjà inscrit ? Se connecter'
    : 'Créer un compte client'
  $('#login output').textContent = ''
}
login.onsubmit = async (e) => {
  e.preventDefault()
  try {
    const data = Object.fromEntries(new FormData(login))
    if (register) await api('auth/register', 'POST', data)
    sessionStorage.token = (await api('auth/login', 'POST', data)).token
    login.reset()
    location.replace('/dashboard')
  } catch (err) {
    $('#login output').textContent = err.message
  }
}
function change(t) {
  tab = t
  query.value = status.value = ''
  page = 1
  render()
}
$('#users').onclick = $('nav button').onclick = () => {
  if (me?.roleId === 1) change('users')
  $('aside').classList.remove('open')
}
$('#roles').onclick = () => change('roles')
query.oninput = status.onchange = () => {
  page = 1
  render()
}
$('#prev').onclick = () => {
  page--
  render()
}
$('#next').onclick = () => {
  page++
  render()
}
function render() {
  const people = tab === 'users',
    noun = people ? 'utilisateur' : 'rôle'
  $('#add').textContent = '＋  Ajouter un ' + noun
  query.placeholder = people
    ? 'Rechercher par nom ou e-mail'
    : 'Rechercher un rôle'
  status.hidden = !people
  for (const b of document.querySelectorAll('#tabs button'))
    b.classList.toggle('chosen', b.id === tab)
  const rows = (people ? users : roles).filter(
    (r) =>
      (r.name + ' ' + (r.email || ''))
        .toLowerCase()
        .includes(query.value.trim().toLowerCase()) &&
      (!status.value || String(r.active) === status.value),
  )
  $('thead').innerHTML =
    '<tr>' +
    (people
      ? ['Utilisateur', 'Adresse e-mail', 'Rôle', 'Statut', 'Actions']
      : ['Rôle', 'Utilisateurs', 'Actions']
    )
      .map((h) => '<th>' + h + '</th>')
      .join('') +
    '</tr>'
  const max = Math.max(1, Math.ceil(rows.length / 8))
  page = Math.min(page, max)
  $('#count').textContent =
    rows.length + ' ' + noun + (rows.length > 1 ? 's' : '')
  $('#page').textContent = page + ' / ' + max
  $('#next').disabled = page === max
  $('#prev').disabled = page === 1
  $('tbody').innerHTML =
    rows
      .slice((page - 1) * 8, page * 8)
      .map((r) => {
        const restore = people && !r.active
        const label = restore ? 'Réactiver' : 'Désactiver'
        const count = users.filter((u) => u.roleId === r.id).length
        return `<tr><td><div class="person">${people ? avatar(r) : icon('shield')}${esc(r.name)}</div></td>
    ${people ? `<td>${esc(r.email)}</td><td><span class="role">${esc(r.role)}</span></td><td><em class="${r.active ? '' : 'inactive'}">${r.active ? 'Actif' : 'Désactivé'}</em></td>` : '<td>' + count + '</td>'}
    <td><button title="Modifier" data-edit="${r.id}" ${!people && r.id <= 2 ? 'disabled' : ''}>${icon('edit')}</button>
    ${people ? `<button class="${restore ? 'restore' : 'deactivate'}" title="${label}" data-action="${r.id}" ${r.id === me.id ? 'disabled' : ''}>${icon('off')}${label}</button>` : ''}
    <button class="remove" title="Supprimer" data-action="${r.id}" ${(people ? r.id === me.id : r.id <= 2 || count) ? 'disabled' : ''}>${icon('trash')}Supprimer</button></td></tr>`
      })
      .join('') || '<tr><td colspan="5">Aucun résultat</td></tr>'
}
$('#add').onclick = () => openEditor()
$('tbody').onclick = (e) => {
  const b = e.target.closest('button')
  if (b && !b.disabled)
    openEditor(
      (tab === 'users' ? users : roles).find(
        (r) => r.id === Number(b.dataset.edit || b.dataset.action),
      ),
      b.title,
    )
}
function openEditor(row = {}, action = 'Modifier') {
  const people = tab === 'users',
    confirm = action !== 'Modifier',
    id = row.id
  const title = confirm
    ? action + ' ' + esc(row.name) + ' ?'
    : (id ? 'Modifier' : 'Ajouter') + (people ? ' un utilisateur' : ' un rôle')
  const removing = action === 'Supprimer'
  const explanation = removing
    ? people
      ? `Le compte <strong>${esc(row.email)}</strong> sera supprimé définitivement. Cette action est irréversible.`
      : 'Ce rôle sera supprimé définitivement.'
    : action === 'Désactiver'
      ? 'Les sessions seront révoquées. Vous pourrez réactiver ce compte plus tard.'
      : 'Ce compte pourra de nouveau se connecter.'
  edit.innerHTML = `<h2>${title}</h2>${
    confirm
      ? `<p>${explanation}</p>`
      : `<label>${people ? 'Nom complet' : 'Nom du rôle'}<input name="name" value="${esc(row.name || '')}" required maxlength="80"></label>
  ${
    people
      ? `<label>Adresse e-mail<input type="email" name="email" required value="${esc(row.email || '')}"></label>
  <label>Rôle<select name="roleId">${roles.map((r) => `<option value="${r.id}" ${r.id === (row.roleId || 2) ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
  ${id ? '' : '<label>Mot de passe<input type="password" name="password" minlength="8" maxlength="128" required></label>'}`
      : ''
  }`
  }
  <output></output><div class="row"><button type="button">Annuler</button><button class="primary${removing ? ' danger' : ''}">${confirm ? action : 'Enregistrer'}</button></div>`
  $('#edit button').onclick = () => $('dialog').close()
  edit.onsubmit = async (e) => {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(edit))
    if (people) {
      data.roleId = Number(data.roleId)
      data.active = row.active ?? 1
    }
    const method = removing ? 'DELETE' : confirm ? 'PATCH' : id ? 'PUT' : 'POST'
    try {
      await api(
        tab + (id ? '/' + id : ''),
        method,
        method === 'DELETE'
          ? undefined
          : confirm
            ? { active: action === 'Réactiver' ? 1 : 0 }
            : data,
      )
      $('dialog').close()
      if (!id) change(tab)
      await refresh()
      notify(removing ? (people ? 'Compte supprimé définitivement' : 'Rôle supprimé') : 'Modification enregistrée')
    } catch (err) {
      if ($('dialog').open) $('#edit output').textContent = err.message
      else notify(err.message)
    }
  }
  $('dialog').showModal()
}
if (location.pathname === '/dashboard') {
  if (sessionStorage.token) refresh().catch((err) => notify(err.message))
  else logout()
} else {
  sessionStorage.removeItem('token')
  showAuth()
}
