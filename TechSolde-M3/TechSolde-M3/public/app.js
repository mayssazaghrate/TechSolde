import { icon } from './icons.js'
import { buildStatsCsv } from './csv.js'

const $ = (selector) => document.querySelector(selector)
const PAGE_SIZE = 8
const statuses = {
  active: 'En cours',
  scheduled: 'Programmé',
  expired: 'Expiré',
  exhausted: 'Épuisé',
  disabled: 'Désactivé',
}
const scopes = {
  all: 'Tout le catalogue',
  category: 'Catégorie',
  product: 'Produit',
}

const items = { promotions: [], coupons: [] }
let me
let tab = 'promotions'
let page = 1
let timer

const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const number = (value) =>
  value.toLocaleString('fr-FR', { maximumFractionDigits: 3 })
const discount = ({ type, value }) =>
  '-' + number(value) + (type === 'percent' ? ' %' : ' DT')
const date = (value) =>
  new Date(value).toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
const target = ({ scope, targetId }) =>
  scopes[scope] + (targetId ? ' ' + targetId : '')

// Convertit une date en valeur locale pour le champ datetime-local
function inputDate(value) {
  const local = new Date(value)
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset())
  return local.toISOString().slice(0, 16)
}

function notify(message) {
  const alert = $('[role=alert]')
  alert.textContent = message
  alert.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (alert.hidden = true), 3500)
}

function logout() {
  sessionStorage.removeItem('token')
  location.replace('/login')
}

async function api(path, method = 'GET', data) {
  const token = sessionStorage.getItem('token')
  const response = await fetch('/api/' + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: 'Bearer ' + token }),
    },
    body: JSON.stringify(data),
  })
  const result = response.status === 204 ? null : await response.json()
  if (response.status === 401 && token) logout()
  if (!response.ok) throw Error(result.error)
  return result
}

function showLayout() {
  $('nav').innerHTML = [
    ['users', 'Utilisateurs et rôles'],
    ['package', 'Produits et catégories'],
    ['tag', 'Promotions et coupons'],
    ['receipt', 'Commandes'],
    ['card', 'Paiements et panier'],
    ['bell', 'Notifications et avis'],
  ]
    .map(
      ([name, label], index) =>
        `<button ${index === 2 ? 'class="selected"' : 'disabled title="Autre service"'}>${icon(name)}${label}<small>M${index + 1}</small></button>`,
    )
    .join('')
  $('#profile').innerHTML = `<div>${escape(me.name)}<br><span>${escape(me.role)}</span></div>
    <button title="Déconnexion" aria-label="Déconnexion">${icon('logout')}</button>`
  $('#profile button').onclick = logout
  $('aside').hidden = false
  $('header').hidden = false
}

async function showOffers() {
  const offers = await api('promotions/active')
  $('#client').hidden = false
  $('#offers').innerHTML =
    offers
      .map(
        (offer) => `<article><strong>${discount(offer)}</strong>
          <h2>${escape(offer.name)}</h2>${escape(target(offer))}<br>
          Jusqu’au ${date(offer.endsAt)}</article>`,
      )
      .join('') || 'Aucune promotion en cours.'
}

async function load() {
  ;[items.promotions, items.coupons] = await Promise.all([
    api('promotions'),
    api('coupons'),
  ])
  $('#workspace').hidden = false
  render()
}

async function start() {
  me = await api('auth/me')
  showLayout()
  await (me.roleId === 1 ? load() : showOffers())
}

function renderStats() {
  const active = (list) => list.filter((item) => item.status === 'active').length
  const uses = items.coupons.reduce((sum, item) => sum + item.usedCount, 0)
  $('#stats').innerHTML = [
    ['percent', 'Promotions en cours', active(items.promotions)],
    ['ticket', 'Coupons en cours', active(items.coupons)],
    ['active', 'Coupons utilisés', uses],
  ]
    .map(
      ([name, label, value], index) =>
        `<div><b class="c${index + 1}">${icon(name)}</b><div>${label}<strong>${value}</strong></div></div>`,
    )
    .join('')
}

function exportStats() {
  const file = new Blob([buildStatsCsv(items.promotions, items.coupons)], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `techsolde-stats-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function cells(item) {
  return tab === 'promotions'
    ? [
        `<div class="person">${icon('percent')}${escape(item.name)}</div>`,
        discount(item),
        `<span class="role">${escape(target(item))}</span>`,
      ]
    : [
        `<div class="person code">${icon('ticket')}${escape(item.code)}</div>`,
        discount(item),
        item.minAmount ? number(item.minAmount) + ' DT' : 'Aucun',
        item.usedCount + ' / ' + (item.maxUses ?? 'illimité'),
      ]
}

function render() {
  const promotions = tab === 'promotions'
  const noun = promotions ? 'promotion' : 'coupon'
  const query = $('#search input').value.trim().toLowerCase()
  const status = $('#status').value
  renderStats()
  $('#add').innerHTML =
    icon('plus') + (promotions ? 'Ajouter une promotion' : 'Ajouter un coupon')
  $('#search input').placeholder = promotions
    ? 'Rechercher une promotion'
    : 'Rechercher un code'
  for (const button of document.querySelectorAll('#tabs button')) {
    button.classList.toggle('chosen', button.id === tab)
  }
  const rows = items[tab].filter(
    (item) =>
      (item.name ?? item.code).toLowerCase().includes(query) &&
      (!status || item.status === status),
  )
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  page = Math.min(page, pages)
  $('thead').innerHTML =
    '<tr>' +
    [
      ...(promotions
        ? ['Promotion', 'Remise', 'Portée']
        : ['Code', 'Remise', 'Montant minimum', 'Utilisations']),
      'Période',
      'Statut',
      'Actions',
    ]
      .map((label) => `<th>${label}</th>`)
      .join('') +
    '</tr>'
  $('tbody').innerHTML =
    rows
      .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      .map((item) => {
        const toggle = item.active ? 'Désactiver' : 'Réactiver'
        const used = item.usedCount > 0
        return `<tr>${[
          ...cells(item),
          date(item.startsAt) + '<br>' + date(item.endsAt),
          `<em class="${item.status}">${statuses[item.status]}</em>`,
        ]
          .map((cell) => `<td>${cell}</td>`)
          .join('')}<td>
          <button title="Modifier" aria-label="Modifier" data-id="${item.id}" data-action="edit">${icon('edit')}</button>
          <button class="${item.active ? 'deactivate' : 'restore'}" data-id="${item.id}" data-action="toggle">${icon('power')}${toggle}</button>
          <button class="remove" data-id="${item.id}" data-action="remove" ${used ? 'disabled title="Coupon déjà utilisé"' : ''}>${icon('trash')}Supprimer</button>
        </td></tr>`
      })
      .join('') || '<tr><td colspan="7">Aucun résultat</td></tr>'
  $('#count').textContent = `${rows.length} ${noun}${rows.length > 1 ? 's' : ''}`
  $('#page').textContent = page + ' / ' + pages
  $('#prev').disabled = page === 1
  $('#next').disabled = page === pages
}

const options = (values, selected) =>
  Object.entries(values)
    .map(
      ([value, label]) =>
        `<option value="${value}" ${value === selected ? 'selected' : ''}>${label}</option>`,
    )
    .join('')

function specificFields(item) {
  return tab === 'promotions'
    ? `<label class="wide">Nom<input name="name" maxlength="80" required value="${escape(item.name ?? '')}"></label>
      <label>Portée<select name="scope">${options(scopes, item.scope)}</select></label>
      <label id="target">Identifiant<input name="targetId" maxlength="80" value="${escape(item.targetId ?? '')}"></label>`
    : `<label class="wide">Code<input class="code" name="code" minlength="3" maxlength="20" pattern="[A-Za-z0-9\\-]+" title="Lettres, chiffres et tirets" required value="${escape(item.code ?? '')}"></label>
      <label>Montant minimum (DT)<input name="minAmount" type="number" min="0" step="0.001" value="${item.minAmount ?? 0}"></label>
      <label>Utilisations maximum<input name="maxUses" type="number" min="1" step="1" placeholder="Illimité" value="${item.maxUses ?? ''}"></label>`
}

function openDialog(title, content, action, danger, submit) {
  const form = $('#edit')
  form.innerHTML = `<h2>${title}</h2>${content}<output></output>
    <div class="row"><button type="button" id="cancel">Annuler</button>
    <button class="primary${danger ? ' danger' : ''}">${action}</button></div>`
  $('#cancel').onclick = () => $('dialog').close()
  form.onsubmit = async (event) => {
    event.preventDefault()
    try {
      await submit(Object.fromEntries(new FormData(form)))
      $('dialog').close()
      await load()
      notify('Modification enregistrée')
    } catch (error) {
      if ($('dialog').open) $('#edit output').textContent = error.message
      else notify(error.message)
    }
  }
  $('dialog').showModal()
}

function openEditor(item = {}) {
  const noun = tab === 'promotions' ? 'une promotion' : 'un coupon'
  const content = `<div class="fields">${specificFields(item)}
    <label>Type de remise<select name="type">${options({ percent: 'Pourcentage (%)', fixed: 'Montant fixe (DT)' }, item.type)}</select></label>
    <label>Valeur<input name="value" type="number" min="0.001" step="0.001" required value="${item.value ?? ''}"></label>
    <label>Début<input name="startsAt" type="datetime-local" required value="${inputDate(item.startsAt ?? new Date())}"></label>
    <label>Fin<input name="endsAt" type="datetime-local" required value="${item.endsAt ? inputDate(item.endsAt) : ''}"></label></div>`
  openDialog(
    (item.id ? 'Modifier ' : 'Ajouter ') + noun,
    content,
    'Enregistrer',
    false,
    (data) => {
      data.value = Number(data.value)
      data.startsAt = new Date(data.startsAt).toISOString()
      data.endsAt = new Date(data.endsAt).toISOString()
      data.active = item.active ?? 1
      if (tab === 'coupons') {
        data.minAmount = Number(data.minAmount)
        data.maxUses = data.maxUses ? Number(data.maxUses) : null
      }
      return item.id
        ? api(`${tab}/${item.id}`, 'PUT', data)
        : api(tab, 'POST', data)
    },
  )
  const scope = $('#edit [name=scope]')
  if (scope) {
    const update = () => {
      $('#target').hidden = scope.value === 'all'
      $('#target input').required = scope.value !== 'all'
    }
    scope.onchange = update
    update()
  }
}

function openRemoval(item) {
  openDialog(
    `Supprimer ${escape(item.name ?? item.code)} ?`,
    '<p>Cette action est irréversible.</p>',
    'Supprimer',
    true,
    () => api(`${tab}/${item.id}`, 'DELETE'),
  )
}

$('#menu').innerHTML = icon('menu')
$('#prev').innerHTML = icon('previous')
$('#next').innerHTML = icon('next')
$('#search').innerHTML =
  icon('search') + '<input type="search" aria-label="Rechercher">'
$('#status').innerHTML =
  '<option value="">Tous les statuts</option>' + options(statuses)

$('#menu').onclick = () => $('aside').classList.toggle('open')
$('#add').onclick = () => openEditor()
$('#export').onclick = exportStats
$('#prev').onclick = () => {
  page--
  render()
}
$('#next').onclick = () => {
  page++
  render()
}
$('#search input').oninput = $('#status').onchange = () => {
  page = 1
  render()
}
$('#tabs').onclick = (event) => {
  if (!event.target.id || event.target.id === 'tabs') return
  tab = event.target.id
  page = 1
  $('#search input').value = $('#status').value = ''
  render()
}
$('tbody').onclick = async (event) => {
  const button = event.target.closest('button')
  if (!button) return
  const item = items[tab].find(({ id }) => id === Number(button.dataset.id))
  if (button.dataset.action === 'edit') return openEditor(item)
  if (button.dataset.action === 'remove') return openRemoval(item)
  try {
    await api(`${tab}/${item.id}`, 'PATCH', { active: item.active ? 0 : 1 })
    await load()
    notify('Modification enregistrée')
  } catch (error) {
    notify(error.message)
  }
}
$('#login').onsubmit = async (event) => {
  event.preventDefault()
  try {
    const data = Object.fromEntries(new FormData(event.target))
    const { token } = await api('auth/login', 'POST', data)
    sessionStorage.setItem('token', token)
    location.replace('/dashboard')
  } catch (error) {
    $('#login output').textContent = error.message
  }
}

if (sessionStorage.getItem('token')) start().catch((error) => notify(error.message))
else $('#auth').hidden = false
