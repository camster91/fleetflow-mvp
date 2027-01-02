import { useId, useState, useRef, useEffect } from 'react'
import { X, ChevronDown } from 'lucide-react'
import { fieldClass, labelClass } from './ui/fields'

interface AutocompleteInputProps {
  value: string
  onChange: (value: string) => void
  recentItems: string[]
  suggestions?: string[]
  placeholder?: string
  label?: string
  ariaLabel?: string
  icon?: React.ReactNode
  allowNew?: boolean
  onSelect?: (value: string) => void
  className?: string
  disabled?: boolean
}

// Render matches as React nodes (never HTML) and match with indexOf so user
// input is never compiled into a RegExp.
export function highlightMatches(text: string, query: string): React.ReactNode[] {
  if (!query) return [text]
  const haystack = text.toLowerCase()
  const needle = query.toLowerCase()
  // Lower-casing can change string length for some characters; only highlight
  // when offsets stay aligned with the original text.
  if (haystack.length !== text.length) return [text]
  const nodes: React.ReactNode[] = []
  let cursor = 0
  let match = haystack.indexOf(needle)
  while (match !== -1) {
    if (match > cursor) nodes.push(text.slice(cursor, match))
    nodes.push(
      <mark key={match} className="bg-primary-200 text-primary-900">
        {text.slice(match, match + needle.length)}
      </mark>
    )
    cursor = match + needle.length
    match = haystack.indexOf(needle, cursor)
  }
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return nodes
}

export default function AutocompleteInput({
  value,
  onChange,
  recentItems,
  suggestions = [],
  placeholder,
  label,
  ariaLabel,
  icon,
  allowNew = true,
  onSelect,
  className = '',
  disabled = false,
}: AutocompleteInputProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [inputValue, setInputValue] = useState(value)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputId = useId()

  // Update input value when prop changes
  useEffect(() => {
    setInputValue(value)
  }, [value])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Filter suggestions based on input
  const filteredRecent = recentItems
    .filter(
      (item) => item.toLowerCase().includes(inputValue.toLowerCase()) && item.toLowerCase() !== inputValue.toLowerCase()
    )
    .slice(0, 5)

  const filteredSuggestions = suggestions
    .filter(
      (item) =>
        item.toLowerCase().includes(inputValue.toLowerCase()) &&
        // With onSelect, picking a name that is already typed still fills in the rest.
        (onSelect || item.toLowerCase() !== inputValue.toLowerCase()) &&
        !recentItems.includes(item)
    )
    .slice(0, 5)

  const hasResults = filteredRecent.length > 0 || filteredSuggestions.length > 0

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value
    setInputValue(newValue)
    onChange(newValue)
    setIsOpen(true)
    setHighlightedIndex(-1)
  }

  const handleSelect = (selectedValue: string) => {
    if (onSelect && suggestions.includes(selectedValue)) {
      // The form decides what the box says, which may be shorter than the line that was picked.
      onSelect(selectedValue)
    } else {
      setInputValue(selectedValue)
      onChange(selectedValue)
    }
    setIsOpen(false)
    inputRef.current?.blur()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const allOptions = [...filteredRecent, ...filteredSuggestions]

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setIsOpen(true)
        setHighlightedIndex((prev) => (prev < allOptions.length - 1 ? prev + 1 : prev))
        break
      case 'ArrowUp':
        e.preventDefault()
        setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : -1))
        break
      case 'Enter':
        e.preventDefault()
        if (highlightedIndex >= 0 && highlightedIndex < allOptions.length) {
          handleSelect(allOptions[highlightedIndex])
        } else if (allowNew && inputValue.trim()) {
          setIsOpen(false)
        }
        break
      case 'Escape':
        setIsOpen(false)
        inputRef.current?.blur()
        break
      case 'Tab':
        setIsOpen(false)
        break
    }
  }

  const handleClear = () => {
    setInputValue('')
    onChange('')
    inputRef.current?.focus()
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label htmlFor={inputId} className={labelClass}>
          {label}
        </label>
      )}

      <div className="relative">
        {icon && <div className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400">{icon}</div>}

        <input
          id={inputId}
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onClick={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          aria-label={ariaLabel || label || placeholder}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={`${inputId}-listbox`}
          aria-autocomplete="list"
          className={`${fieldClass} pr-16 ${icon ? 'pl-10' : ''} ${disabled ? 'bg-gray-100 cursor-not-allowed' : ''}`}
        />

        {inputValue && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-8 top-1/2 transform -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
            aria-label={`Clear ${ariaLabel || label || 'this box'}`}
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <ChevronDown
          className={`absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </div>

      {/* Dropdown */}
      {isOpen && (hasResults || (!!inputValue && !allowNew)) && (
        <div
          id={`${inputId}-listbox`}
          role="listbox"
          className="absolute z-50 w-full mt-1 bg-white rounded-2xl shadow-[0_12px_40px_#0c2f2938] max-h-64 overflow-auto"
        >
          {/* Recent Items Section */}
          {filteredRecent.length > 0 && (
            <div>
              <div className="px-4 pb-1 pt-3 text-base text-slate-500">Recent</div>
              {filteredRecent.map((item, index) => (
                <button
                  type="button"
                  key={`recent-${item}`}
                  onClick={() => handleSelect(item)}
                  className={`flex min-h-11 w-full items-center px-4 py-2 text-left text-lg hover:bg-tint ${
                    highlightedIndex === index ? 'bg-primary-50 text-primary-700' : 'text-gray-700'
                  }`}
                >
                  <span>{highlightMatches(item, inputValue)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Suggestions Section */}
          {filteredSuggestions.length > 0 && (
            <div>
              {filteredRecent.length > 0 && <div className="border-t border-gray-100" />}
              <div className="px-4 pb-1 pt-3 text-base text-slate-500">Saved</div>
              {filteredSuggestions.map((item, index) => (
                <button
                  type="button"
                  key={`sugg-${item}`}
                  onClick={() => handleSelect(item)}
                  className={`flex min-h-11 w-full items-center px-4 py-2 text-left text-lg hover:bg-tint ${
                    highlightedIndex === filteredRecent.length + index
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-gray-700'
                  }`}
                >
                  <span>{highlightMatches(item, inputValue)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Empty State */}
          {inputValue && !hasResults && !allowNew && (
            <div className="px-3 py-4 text-sm text-gray-500 text-center">No matches found</div>
          )}

          {/* Add New Option */}
          {inputValue && allowNew && !recentItems.includes(inputValue) && !filteredSuggestions.includes(inputValue) && (
            <div>
              {(filteredRecent.length > 0 || filteredSuggestions.length > 0) && (
                <div className="border-t border-gray-100" />
              )}
              <button
                type="button"
                onClick={() => handleSelect(inputValue)}
                className="min-h-11 w-full px-4 py-2 text-left text-lg font-semibold text-deep hover:bg-tint"
              >
                Use “{inputValue}”
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
