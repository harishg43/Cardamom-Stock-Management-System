import { useState } from 'react'
import FarmerSelect from '../components/FarmerSelect'

const initialMovement = {
  farmerId: '',
  customerName: '',
  customerSearch: '',
  customerPhone: '',
  stockDate: '',
  movementType: 'in',
  afterDryBags: '',
  afterDryWeight: '',
  reason: '',
}

function StockMovement({ canManage, onSubmit, farmerOptions = [], t = (value) => value }) {
  const [form, setForm] = useState(initialMovement)
  const [saving, setSaving] = useState(false)
  const [validationMessage, setValidationMessage] = useState('')
  const selectedCustomer = farmerOptions.find((customer) => customer.id === form.farmerId)

  const handleChange = (field) => (event) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    const afterDryWeight = Number(form.afterDryWeight)
    const afterDryBags = form.afterDryBags === '' ? null : Number(form.afterDryBags)
    const hasValidBags =
      afterDryBags === null ||
      (Number.isInteger(afterDryBags) && afterDryBags >= 0)
    if (
      !selectedCustomer ||
      !form.stockDate ||
      !Number.isFinite(afterDryWeight) ||
      afterDryWeight <= 0 ||
      !hasValidBags ||
      (afterDryBags !== null && afterDryWeight <= 0) ||
      (form.movementType === 'out' && !form.reason.trim())
    ) {
      setValidationMessage(
        !selectedCustomer
          ? t('customerSelectionRequired')
          : form.movementType === 'out' && !form.reason.trim()
            ? t('reasonRequired')
            : t('stockFieldsInvalid'),
      )
      return
    }

    setValidationMessage('')
    setSaving(true)
    try {
      const saved = await onSubmit({
        farmerId: form.farmerId,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        stockDate: form.stockDate,
        movementType: form.movementType,
        afterDryBags,
        afterDryWeight,
        reason: form.reason.trim(),
      })

      if (saved) setForm(initialMovement)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stock-form" onSubmit={handleSubmit}>
      {!canManage ? <p className="permission-note">{t('adminOnlyStockNote')}</p> : null}
      <fieldset className="form-fieldset" disabled={!canManage}>
        <FarmerSelect
          farmerOptions={farmerOptions}
          value={form.farmerId}
          searchValue={selectedCustomer?.name ?? form.customerSearch}
          onSearchChange={(customerSearch) => setForm((previous) => ({ ...previous, customerSearch }))}
          label={t('customerName')}
          placeholder={t('customerSearchPlaceholder')}
          noResults={t('noRegisteredCustomers')}
          mobileMissing={t('mobileNumberMissing')}
          onChange={(selected) => {
            const customer = typeof selected === 'object' ? selected : null
            setForm((previous) => ({
              ...previous,
              farmerId: customer?.id ?? '',
              customerName: customer?.name ?? '',
              customerSearch: customer?.name ?? previous.customerSearch,
              customerPhone: customer?.phone ?? '',
            }))
          }}
          disabled={!canManage}
        />
        <label>
          {t('phoneNumber')}
          <input
            type="text"
            value={selectedCustomer?.phone ?? form.customerPhone}
            readOnly
            placeholder={selectedCustomer ? t('mobileNumberMissing') : t('selectCustomerPhonePrompt')}
          />
        </label>

        <label>
          {t('date')}
          <input type="date" value={form.stockDate} onChange={handleChange('stockDate')} />
        </label>

        <label>
          {t('movementType')}
          <select value={form.movementType} onChange={handleChange('movementType')}>
            <option value="in">{t('stockIn')}</option>
            <option value="out">{t('stockOut')}</option>
          </select>
        </label>

        {form.movementType === 'out' ? (
          <label>
            {t('reason')}
            <textarea
              value={form.reason}
              onChange={handleChange('reason')}
              placeholder={t('reasonPlaceholder')}
              rows={3}
            />
          </label>
        ) : null}

        {form.movementType === 'out' && !form.reason.trim() ? (
          <p className="auth-message">{t('reasonRequired')}</p>
        ) : null}

        <fieldset className="bag-weight-section">
          <legend>After Dry</legend>
          <label>
            Number of Bags
            <input
              type="number"
              min="0"
              step="1"
              value={form.afterDryBags}
              onChange={handleChange('afterDryBags')}
              placeholder="4"
            />
          </label>
          <label>
            {t('afterDryWeight')}
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.afterDryWeight}
              onChange={handleChange('afterDryWeight')}
              placeholder="25"
            />
          </label>
        </fieldset>

        <div className="actions">
          <button type="submit" disabled={saving}>{saving ? t('saving') : t('submitMovement')}</button>
        </div>
        {validationMessage ? <p className="auth-message" role="alert">{validationMessage}</p> : null}
      </fieldset>
    </form>
  )
}

export default StockMovement
