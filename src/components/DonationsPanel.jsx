import { useCallback, useEffect, useState } from 'react'
import { linkDonation, listDonations } from '../api/admin.js'
import { Panel } from './AppShell.jsx'
import { formatDate } from './RoomCard.jsx'

const money = (amount, currency) =>
  Number(amount).toLocaleString('pt-BR', { style: 'currency', currency: /^[A-Z]{3}$/.test(currency) ? currency : 'BRL' })

// Só para contas Dev: doações que chegaram do Ko-fi. Quem esqueceu o código é
// ligado à conta aqui; reembolso se desfaz desligando a doação.
export default function DonationsPanel() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  const reload = useCallback(
    () =>
      listDonations()
        .then(setItems)
        .catch((e) => setError(e.message)),
    [],
  )

  useEffect(() => {
    reload()
  }, [reload])

  return (
    <Panel title="Doações" description="Doações recebidas pelo Ko-fi. As sem conta precisam ser ligadas à mão.">
      {error && <p className="form__error form__error--block">{error}</p>}
      {!items && !error && <p className="form__note">Carregando doações…</p>}
      {items?.length === 0 && <div className="empty"><p>Nenhuma doação recebida ainda.</p></div>}
      {items?.length > 0 && (
        <ul className="donation-list">
          {items.map((item) => (
            <DonationRow key={item.message_id} item={item} onChanged={reload} />
          ))}
        </ul>
      )}
    </Panel>
  )
}

function DonationRow({ item, onChanged }) {
  const [username, setUsername] = useState('')
  const [reais, setReais] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const needsValue = item.brl_cents === null

  const run = async (action) => {
    setBusy(true)
    setError('')
    try {
      await action()
      await onChanged()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const link = () => {
    const cents = needsValue ? Math.round(Number(reais.replace(',', '.')) * 100) : null
    if (needsValue && !(cents > 0)) return setError('Informe quanto essa doação vale em reais.')
    run(() => linkDonation(item.message_id, username.trim().replace(/^@/, ''), cents))
  }

  return (
    <li className="donation-row">
      <strong>
        {money(item.amount, item.currency)} · {item.is_subscription ? 'Assinatura' : 'Doação'}
        {item.username ? ` · @${item.username}` : ' · sem conta'}
      </strong>
      <span className="donation-row__meta">
        {item.from_name || 'Anônimo'} · {formatDate(item.donated_at)}
        {item.message ? ` · "${item.message}"` : ''}
      </span>
      {error && <small className="form__error">{error}</small>}
      <div className="donation-row__actions">
        {item.username ? (
          <button className="btn btn--sm btn--ghost" disabled={busy} onClick={() => run(() => linkDonation(item.message_id, null))}>
            Desligar da conta
          </button>
        ) : (
          <>
            <input
              placeholder="@usuário"
              aria-label="Conta que fez a doação"
              value={username}
              disabled={busy}
              onChange={(e) => setUsername(e.target.value)}
            />
            {needsValue && (
              <input
                placeholder="Valor em R$"
                aria-label="Valor da doação em reais"
                inputMode="decimal"
                value={reais}
                disabled={busy}
                onChange={(e) => setReais(e.target.value)}
              />
            )}
            <button className="btn btn--sm" disabled={busy || !username.trim()} onClick={link}>
              Ligar à conta
            </button>
          </>
        )}
      </div>
    </li>
  )
}
