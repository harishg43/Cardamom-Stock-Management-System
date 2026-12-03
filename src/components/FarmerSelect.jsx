import { useEffect, useId, useMemo, useRef, useState } from 'react'

function FarmerSelect({
  farmerOptions = [],
  value,
  searchValue = '',
  onSearchChange = () => {},
  onChange,
  label,
  placeholder = 'Search and select customer',
  noResults = 'No matching registered customers',
  mobileMissing = 'Mobile number missing',
  disabled = false,
}) {
  const options = useMemo(
    () => farmerOptions
      .map((farmer) => ({
        ...farmer,
        name: String(farmer.name ?? '').trim(),
        phone: String(farmer.phone ?? '').trim(),
      }))
      .filter((farmer) => farmer.id && farmer.name)
      .sort((a, b) => a.name.localeCompare(b.name)),
    [farmerOptions],
  )

  const selected = options.find((farmer) => farmer.id === value)
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const optionsId = useId()

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const matches = useMemo(() => {
    const search = searchValue.trim().toLocaleLowerCase()
    if (!search) return options
    return options.filter((farmer) =>
      farmer.name.toLocaleLowerCase().includes(search) ||
      farmer.phone.includes(search),
    )
  }, [searchValue, options])

  return (
    <div className="farmer-select" ref={rootRef}>
      <label>
        {label}
        <input
          type="text"
          value={searchValue}
          disabled={disabled}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={optionsId}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            onSearchChange(event.target.value)
            setOpen(true)
            if (selected) onChange('')
          }}
        />
      </label>
      {open && !disabled ? (
        <div className="farmer-select-options" id={optionsId} role="listbox">
          {matches.length ? matches.map((farmer) => (
            <button
              type="button"
              role="option"
              aria-selected={farmer.id === value}
              key={farmer.id}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(farmer)
                onSearchChange(farmer.name)
                setOpen(false)
              }}
            >
              <strong>{farmer.name}</strong>
              <span>{farmer.phone || mobileMissing}</span>
            </button>
          )) : (
            <p>{noResults}</p>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default FarmerSelect
