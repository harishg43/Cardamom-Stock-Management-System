import { useEffect, useMemo, useState } from 'react'
import FarmerSelect from '../components/FarmerSelect'
import { formatDryingRatio, getDryingRatio } from '../services/dryingRatio'

const emptyForm = {
  farmerId: '',
  customerName: '',
  customerSearch: '',
  customerPhone: '',
  stockDate: '',
  beforeDryBags: '',
  beforeDryWeight: '',
  afterDryBags: '',
  afterDryWeight: '',
}

function AddStock({ onSave, editItem, onCancelEdit, canManage, farmerOptions = [], t = (value) => value }) {
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [validationMessage, setValidationMessage] = useState('')
  const selectedCustomer = farmerOptions.find((customer) => customer.id === form.farmerId)

  useEffect(() => {
    if (!editItem) {
      setForm(emptyForm)
      return
    }

    setForm({
      farmerId: editItem.farmerId ?? editItem.ownerId ?? '',
      customerName: editItem.customerName,
      customerSearch: editItem.customerName,
      customerPhone: editItem.customerPhone ?? '',
      stockDate: editItem.stockDate,
      beforeDryBags: editItem.beforeDryBags == null ? '' : String(editItem.beforeDryBags),
      beforeDryWeight: editItem.beforeDryWeight == null ? '' : String(editItem.beforeDryWeight),
      afterDryBags: editItem.afterDryBags == null ? '' : String(editItem.afterDryBags),
      afterDryWeight: editItem.afterDryWeight == null ? '' : String(editItem.afterDryWeight),
    })
  }, [editItem])

  const ratio = useMemo(() => getDryingRatio(form.beforeDryWeight, form.afterDryWeight), [
    form.afterDryWeight,
    form.beforeDryWeight,
  ])

  const handleChange = (field) => (event) => {
    setForm((previous) => ({
      ...previous,
      [field]: event.target.value,
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    const beforeBagCount = form.beforeDryBags === '' ? null : Number(form.beforeDryBags)
    const beforeWeight = form.beforeDryWeight === '' ? null : Number(form.beforeDryWeight)
    const afterBagCount = form.afterDryBags === '' ? null : Number(form.afterDryBags)
    const afterWeight = form.afterDryWeight === '' ? null : Number(form.afterDryWeight)

    const validBags = (bags) => bags === null || (Number.isInteger(bags) && bags >= 0)
    const paired = (bags, weight) =>
      (bags === null && weight === null) ||
      (bags !== null && weight !== null && Number.isFinite(weight) && weight >= 0)

    const beforeProvided = beforeBagCount !== null || beforeWeight !== null
    const afterProvided = afterBagCount !== null || afterWeight !== null

    if (
      !selectedCustomer ||
      !form.stockDate ||
      (!beforeProvided && !afterProvided) ||
      !validBags(beforeBagCount) ||
      !validBags(afterBagCount) ||
      !paired(beforeBagCount, beforeWeight) ||
      !paired(afterBagCount, afterWeight)
    ) {
      setValidationMessage(!selectedCustomer ? t('customerSelectionRequired') : t('stockFieldsInvalid'))
      return
    }

    setValidationMessage('')
    setSaving(true)
    try {
      const saved = await onSave({
        farmerId: form.farmerId,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        stockDate: form.stockDate,
        beforeDryBags: beforeBagCount,
        beforeDryWeight: beforeWeight,
        afterDryBags: afterBagCount,
        afterDryWeight: afterWeight,
        dryingRatio: getDryingRatio(beforeWeight, afterWeight) ?? 0,
      })

      if (saved) setForm(emptyForm)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="panel">
      <h2>{editItem ? t('editStock') : t('addCardamomStock')}</h2>
      {!canManage ? <p className="permission-note">{t('adminOnlyStockNote')}</p> : null}
      <form className="stock-form" onSubmit={handleSubmit}>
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
            disabled={!canManage || Boolean(editItem)}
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
          <input
            type="date"
            value={form.stockDate}
            onChange={handleChange('stockDate')}
          />
        </label>

        <fieldset className="bag-weight-section">
          <legend>Before Dry</legend>
          <label>
            Number of Bags
            <input
              type="number"
              min="0"
              step="1"
              value={form.beforeDryBags}
              onChange={handleChange('beforeDryBags')}
              placeholder="10"
            />
          </label>
          <label>
            {t('beforeDryWeight')}
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.beforeDryWeight}
              onChange={handleChange('beforeDryWeight')}
              placeholder="120"
            />
          </label>
        </fieldset>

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

        <p className="ratio-text">{t('dryedRatio')}: {formatDryingRatio(ratio)}</p>

        <div className="actions">
          <button type="submit" disabled={saving}>{saving ? t('saving') : editItem ? t('updateStock') : t('saveStock')}</button>
          {editItem ? (
            <button type="button" className="secondary" onClick={onCancelEdit}>
              {t('cancel')}
            </button>
          ) : null}
        </div>
        {validationMessage ? <p className="auth-message" role="alert">{validationMessage}</p> : null}
        </fieldset>
      </form>
    </section>
  )
}

export default AddStock