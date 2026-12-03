import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { Download, FileText } from 'lucide-react'
import FarmerSelect from './FarmerSelect'
import {
  getCustomerReportData,
  getCustomerReportSummary,
  getCustomerRoundHistory,
  isStockOutRecord,
} from '../services/customerReport'

const toIsoDate = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const getStockDate = (stock) => String(stock?.stockDate ?? '').slice(0, 10)

const formatBags = (value) => value == null || value === '' ? 'Unavailable' : String(value)

const formatWeight = (value) => value == null || value === '' || !Number.isFinite(Number(value))
  ? 'Unavailable'
  : `${Math.abs(Number(value)).toFixed(2)} kg`

function ReportsPage({
  stocks,
  rounds = [],
  farmerOptions = [],
  isSuperAdmin,
  roleLabel,
  generatedBy,
  t = (key) => key,
}) {
  const [reportType, setReportType] = useState('custom')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState(toIsoDate(new Date()))
  const [farmerKey, setFarmerKey] = useState('')
  const [farmerSearch, setFarmerSearch] = useState('')
  const [stockType, setStockType] = useState('all')
  const [selectedRoundId, setSelectedRoundId] = useState('')
  const [message, setMessage] = useState('')
  const selectedCustomer = farmerOptions.find((farmer) => farmer.id === farmerKey) ?? null
  const customerRounds = getCustomerRoundHistory(rounds, farmerKey)
  const selectedRound = customerRounds.find(
    (round) => String(round.id) === String(selectedRoundId),
  ) ?? null
  const reportData = getCustomerReportData(
    stocks,
    farmerKey,
    fromDate,
    toDate,
    selectedRound,
  )
  const earliestRecordDate = reportData.periodRecords.reduce((earliest, stock) => {
    const stockDate = getStockDate(stock)
    return stockDate && (!earliest || stockDate < earliest) ? stockDate : earliest
  }, '')
  const reportStartDate = selectedRound?.startDate &&
    (!fromDate || selectedRound.startDate > fromDate)
    ? selectedRound.startDate
    : fromDate || earliestRecordDate || t('allHistory')
  const reportEndDate = selectedRound?.endDate &&
    (!toDate || selectedRound.endDate < toDate)
    ? selectedRound.endDate
    : toDate || t('allHistory')
  const filteredRecords = selectedRoundId && !selectedRound
    ? []
    : reportData.periodRecords.filter((stock) => (
      stockType === 'in'
        ? !isStockOutRecord(stock)
        : stockType === 'out'
          ? isStockOutRecord(stock)
          : true
    ))
  const summary = getCustomerReportSummary(filteredRecords)

  const formatTotalWeight = (field) =>
    field.hasValues ? `${field.value.toFixed(2)} kg` : 'Unavailable'
  const formatTotalBags = (field) =>
    field.hasValues ? `${field.value} bags` : 'Unavailable'
  const getRoundNumber = (record) => {
    const round = rounds.find((item) =>
      String(item.id) === String(record.roundId) &&
      String(item.customerId ?? '') === String(record.farmerId ?? record.ownerId ?? record.userId ?? ''),
    )
    return round?.roundNumber ?? '-'
  }

  const applyPreset = (type) => {
    setReportType(type)
    if (type === 'stock-in') setStockType('in')
    else if (type === 'stock-out') setStockType('out')
    else setStockType('all')

    const now = new Date()
    const end = toIsoDate(now)
    let start = end
    if (type === 'weekly') {
      const date = new Date(now)
      date.setDate(date.getDate() - 6)
      start = toIsoDate(date)
    } else if (type === 'monthly') {
      start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
    }
    setFromDate(start)
    setToDate(end)
  }

  const generatePdf = async () => {
    setMessage('')
    if (fromDate && toDate && fromDate > toDate) {
      setMessage(t('reportDateOrder'))
      return
    }

    if (farmerKey && !selectedCustomer) {
      setMessage(t('selectedCustomerUnavailable'))
      return
    }

    if (selectedRoundId && !selectedRound) {
      setMessage(t('selectedRoundUnavailable'))
      return
    }

    const records = filteredRecords

    const typeTitles = {
      daily: t('dailyStockReport'),
      weekly: t('weeklyStockReport'),
      monthly: t('monthlyStockReport'),
      custom: t('customDateRangeReport'),
      farmer: t('farmerWiseStockReport'),
      'stock-in': t('stockInReport'),
      'stock-out': t('stockOutReport'),
      complete: t('completeStockReport'),
    }
    const title = typeTitles[reportType] || 'Stock Report'

    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
    const pageWidth = doc.internal.pageSize.getWidth()
    const generatedAt = new Date()
    const renderHeader = () => {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(15)
      doc.setTextColor(15, 118, 110)
      doc.text('Gurusamy Cardamom Management System', pageWidth / 2, 32, { align: 'center' })
      doc.setTextColor(30, 41, 59)
      doc.setFontSize(11)
      doc.text(title, pageWidth / 2, 50, { align: 'center' })
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.text(`Generated: ${generatedAt.toLocaleString()}`, 40, 68)
      doc.text(`Selected range: ${reportStartDate} to ${reportEndDate}`, pageWidth - 40, 68, { align: 'right' })
    }
    const renderFooter = (data) => {
      const height = doc.internal.pageSize.getHeight()
      doc.setDrawColor(203, 213, 225)
      doc.line(40, height - 38, pageWidth - 40, height - 38)
      doc.setFontSize(8)
      doc.setTextColor(71, 85, 105)
      doc.text(`Generated By: ${generatedBy}`, 40, height - 23)
      doc.text(`Role: ${roleLabel}`, 220, height - 23)
      doc.text(`Timestamp: ${generatedAt.toISOString()}`, 350, height - 23)
      doc.text(`Page ${data.pageNumber}`, pageWidth - 40, height - 23, { align: 'right' })
    }

    renderHeader()
    doc.setFontSize(10)
    doc.setTextColor(30, 41, 59)
    let summaryY = 92
    if (selectedCustomer) {
      doc.text(`Customer: ${selectedCustomer.name}`, 40, summaryY)
      if (selectedCustomer.phone) {
        doc.text(`Mobile: ${selectedCustomer.phone}`, 340, summaryY)
      }
      summaryY += 16
    }
    if (selectedRound) {
      doc.text(`Round: ${selectedRound.roundNumber ?? '-'}`, 40, summaryY)
      summaryY += 16
    }
    doc.setFont('helvetica', 'bold')
    doc.text(`Total Entries: ${summary.totalEntries}`, 40, summaryY)
    doc.setTextColor(21, 128, 61)
    doc.text(`Total Stock In: ${formatTotalWeight(summary.stockIn)} (${summary.stockInEntries} entries)`, 220, summaryY)
    doc.setTextColor(185, 28, 28)
    doc.text(`Total Stock Out: ${formatTotalWeight(summary.stockOut)} (${summary.stockOutEntries} entries)`, 480, summaryY)
    doc.setTextColor(30, 41, 59)
    summaryY += 18
    doc.setFont('helvetica', 'normal')
    doc.text(
      `Before Dry: ${formatTotalWeight(summary.beforeDryWeight)} / ${formatTotalBags(summary.beforeDryBags)} (${summary.beforeDryEntries} entries)`,
      40,
      summaryY,
    )
    doc.text(
      `After Dry: ${formatTotalWeight(summary.afterDryWeight)} / ${formatTotalBags(summary.afterDryBags)} (${summary.afterDryEntries} entries)`,
      340,
      summaryY,
    )
    summaryY += 16
    doc.text(
      `Drying Ratio: ${summary.dryingRatio == null ? 'Unavailable' : `${summary.dryingRatio.toFixed(2)}%`}`,
      40,
      summaryY,
    )
    summaryY += 8

    const rows = records.map((record) => [
      new Date(`${getStockDate(record)}T00:00:00`).toLocaleDateString('en-GB'),
      record.customerName,
      getRoundNumber(record),
      formatWeight(record.beforeDryWeight),
      formatBags(record.beforeDryBags),
      formatWeight(record.afterDryWeight),
      formatBags(record.afterDryBags),
      isStockOutRecord(record) ? 'Stock Out' : 'Stock In',
    ])

    autoTable(doc, {
      startY: summaryY + 12,
      head: [['Date', 'Customer Name', 'Round', 'Before Dry (kg)', 'Before Dry Bags', 'After Dry (kg)', 'After Dry Bags', 'Movement Type']],
      body: rows,
      styles: { fontSize: 8, cellPadding: 5, overflow: 'linebreak', textColor: [30, 41, 59] },
      headStyles: { fillColor: [15, 70, 80], textColor: [255, 255, 255], fontStyle: 'bold' },
      didParseCell: (data) => {
        if (data.section !== 'body') return
        const isOut = isStockOutRecord(records[data.row.index])
        data.cell.styles.fillColor = isOut ? [254, 242, 242] : [240, 253, 244]
        if (data.column.index === 7) {
          data.cell.styles.textColor = isOut ? [185, 28, 28] : [21, 128, 61]
          data.cell.styles.fontStyle = 'bold'
        }
      },
      margin: { left: 40, right: 40, top: 82, bottom: 48 },
      didDrawPage: (data) => {
        if (data.pageNumber > 1) renderHeader()
        renderFooter(data)
      },
    })

    if (!rows.length) {
      doc.setFontSize(10)
      doc.text('No stock records found for the selected filters.', 40, summaryY + 30)
    }

    const safeTitle = title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const fileStartDate = fromDate || earliestRecordDate || 'all-history'
    const fileEndDate = toDate || 'all-history'
    const fileName = `${safeTitle}-${fileStartDate}-to-${fileEndDate}.pdf`

    if (Capacitor.isNativePlatform()) {
      try {
        const pdfData = doc.output('arraybuffer')
        const bytes = new Uint8Array(pdfData)
        let binary = ''
        for (let index = 0; index < bytes.length; index += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
        }
        const data = btoa(binary)
        await Filesystem.writeFile({
          path: fileName,
          data,
          directory: Directory.Cache,
        })
        const { uri } = await Filesystem.getUri({
          path: fileName,
          directory: Directory.Cache,
        })
        await Share.share({
          title: 'Gurusamy Cardamom Management System PDF',
          text: fileName,
          url: uri,
          dialogTitle: 'Share or save PDF',
        })
        setMessage('PDF is ready to share or save.')
      } catch (error) {
        setMessage(t('pdfDownloadFailed').replace('{error}', error.message || 'Unknown error'))
      }
      return
    }

    doc.save(fileName)
    setMessage(t('pdfDownloadStarted'))
  }

  return (
    <section className="panel report-pdf-panel" aria-labelledby="pdf-report-title">
      <div className="report-section-heading">
        <div>
          <p className="report-kicker">{t('reports')}</p>
          <h2 id="pdf-report-title">
            <FileText size={19} aria-hidden="true" />
            {t('reportPdfTitle')}
          </h2>
          <p className="report-description">{t('reportPdfHelp')}</p>
        </div>
      </div>
      <div className="report-filter-grid">
        <label>
          {t('reportType')}
          <select value={reportType} onChange={(event) => applyPreset(event.target.value)}>
            <option value="daily">{t('dailyStockReport')}</option>
            <option value="weekly">{t('weeklyStockReport')}</option>
            <option value="monthly">{t('monthlyStockReport')}</option>
            <option value="custom">{t('customDateRangeReport')}</option>
            <option value="farmer">{t('farmerWiseStockReport')}</option>
            <option value="stock-in">{t('stockInReport')}</option>
            <option value="stock-out">{t('stockOutReport')}</option>
            {isSuperAdmin ? <option value="complete">{t('completeStockReport')}</option> : null}
          </select>
        </label>
        <label>{t('fromDate')}<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
        <label>{t('toDate')}<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
        <FarmerSelect
          farmerOptions={farmerOptions}
          value={farmerKey}
          searchValue={farmerSearch}
          onSearchChange={setFarmerSearch}
          onChange={(customer) => {
            if (customer && typeof customer !== 'string') {
              setFarmerKey(customer.id)
              setFarmerSearch(customer.name)
              setSelectedRoundId('')
            } else {
              setFarmerKey('')
              setSelectedRoundId('')
            }
          }}
          label={t('reportCustomer')}
          placeholder={t('searchCustomer')}
          noResults={t('noMatchingCustomers')}
          mobileMissing={t('mobileNumberNotRegistered')}
        />
        <label>
          {t('phoneNumber')}
          <input
            type="text"
            value={selectedCustomer?.phone ?? ''}
            readOnly
            placeholder={selectedCustomer
              ? t('mobileNumberNotRegistered')
              : t('selectCustomerToSeePhone')}
          />
        </label>
        <label>
          {t('stockType')}
          <select value={stockType} onChange={(event) => setStockType(event.target.value)}>
            <option value="all">{t('allStock')}</option>
            <option value="in">{t('stockInReport')}</option>
            <option value="out">{t('stockOutReport')}</option>
          </select>
        </label>
        <label>
          {t('reportRound')}
          <select
            value={selectedRoundId}
            onChange={(event) => setSelectedRoundId(event.target.value)}
            disabled={!selectedCustomer}
          >
            <option value="">{t('allRounds')}</option>
            {customerRounds.map((round) => (
              <option key={round.id} value={round.id}>
                {`${t('roundLabel')} ${round.roundNumber ?? '-'} · ${round.startDate || '-'} – ${round.endDate || t('roundOpen')}`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="report-scope-card" role="status">
        <div>
          <span className="report-scope-label">{t('reportDataScope')}</span>
          <strong>
            {selectedCustomer?.name ||
              (farmerKey ? t('selectedCustomerUnavailable') : t('allPermittedCustomers'))}
          </strong>
          <span className="report-scope-hint">
            {selectedCustomer
              ? t('reportScopeCustomerHelp')
              : farmerKey
                ? t('selectedCustomerUnavailable')
                : t('reportScopeAllHelp')}
          </span>
        </div>
        {selectedCustomer?.phone ? (
          <span className="report-scope-phone">{selectedCustomer.phone}</span>
        ) : null}
      </div>
      <div className="actions report-form-actions report-pdf-actions">
        {farmerKey ? (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setFarmerKey('')
              setFarmerSearch('')
              setSelectedRoundId('')
            }}
          >
            {t('allPermittedCustomers')}
          </button>
        ) : null}
        <button type="button" onClick={generatePdf}>
          <Download size={16} aria-hidden="true" />
          {t('generatePdf')}
        </button>
      </div>
      {message ? <p className="report-page-message" role="status" aria-live="polite">{message}</p> : null}
      <p className="report-permission-note">
        {t('reportAccessNote').replace('{role}', roleLabel)}
      </p>
      <section className="report-results" aria-labelledby="report-results-title">
        <div className="report-section-heading">
          <div>
            <p className="report-kicker">{t('reports')}</p>
            <h2 id="report-results-title">{t('reportResults')}</h2>
            <p className="report-description">
              {selectedCustomer ? `${t('reportCustomer')}: ${selectedCustomer.name}` : t('reportScopeAllHelp')}
              {selectedRound ? ` · ${t('roundLabel')} ${selectedRound.roundNumber ?? '-'}` : ''}
              {` · ${reportStartDate} – ${reportEndDate}`}
            </p>
          </div>
        </div>
        <div className="report-summary-grid">
          <article className="report-summary-card">
            <span>{t('totalEntries')}</span>
            <strong>{summary.totalEntries}</strong>
          </article>
          <article className="report-summary-card is-stock-in">
            <span>{t('stockIn')}</span>
            <strong>{formatTotalWeight(summary.stockIn)}</strong>
            <small>{summary.stockInEntries} {t('entries')}</small>
          </article>
          <article className="report-summary-card is-stock-out">
            <span>{t('stockOut')}</span>
            <strong>{formatTotalWeight(summary.stockOut)}</strong>
            <small>{summary.stockOutEntries} {t('entries')}</small>
          </article>
          <article className="report-summary-card">
            <span>{t('beforeDryWeight')}</span>
            <strong>{formatTotalWeight(summary.beforeDryWeight)}</strong>
            <small>{summary.beforeDryEntries} {t('entries')}</small>
          </article>
          <article className="report-summary-card">
            <span>{t('beforeDryBags')}</span>
            <strong>{formatTotalBags(summary.beforeDryBags)}</strong>
          </article>
          <article className="report-summary-card">
            <span>{t('afterDryWeight')}</span>
            <strong>{formatTotalWeight(summary.afterDryWeight)}</strong>
            <small>{summary.afterDryEntries} {t('entries')}</small>
          </article>
          <article className="report-summary-card">
            <span>{t('afterDryBags')}</span>
            <strong>{formatTotalBags(summary.afterDryBags)}</strong>
          </article>
          <article className="report-summary-card">
            <span>{t('dryingRatio')}</span>
            <strong>{summary.dryingRatio == null ? 'Unavailable' : `${summary.dryingRatio.toFixed(2)}%`}</strong>
          </article>
        </div>
        {filteredRecords.length ? (
          <div className="table-wrap report-table-wrap">
            <table className="report-transaction-table">
              <thead>
                <tr>
                  <th>{t('date')}</th>
                  <th>{t('customerName')}</th>
                  <th>{t('roundLabel')}</th>
                  <th>{t('beforeDryWeight')}</th>
                  <th>{t('beforeDryBags')}</th>
                  <th>{t('afterDryWeight')}</th>
                  <th>{t('afterDryBags')}</th>
                  <th>{t('movementType')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map((record) => {
                  const isOut = isStockOutRecord(record)
                  return (
                    <tr key={record.id} className={isOut ? 'stock-out-row' : 'stock-in-row'}>
                      <td>{new Date(`${getStockDate(record)}T00:00:00`).toLocaleDateString('en-GB')}</td>
                      <td>{record.customerName || '-'}</td>
                      <td>{getRoundNumber(record)}</td>
                      <td>{formatWeight(record.beforeDryWeight)}</td>
                      <td>{formatBags(record.beforeDryBags)}</td>
                      <td>{formatWeight(record.afterDryWeight)}</td>
                      <td>{formatBags(record.afterDryBags)}</td>
                      <td>
                        <span className={`movement-badge ${isOut ? 'is-stock-out' : 'is-stock-in'}`}>
                          {isOut ? t('stockOut') : t('stockIn')}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty-state">{t('noReportRecords')}</p>
        )}
      </section>
    </section>
  )
}

export default ReportsPage
