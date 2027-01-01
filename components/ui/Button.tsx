/**
 * Button Component
 *
 * A comprehensive button system for Stopline with multiple variants, sizes,
 * and states. Supports loading states and icons.
 *
 * @example
 * ```tsx
 * <Button variant="primary" size="md" onClick={handleClick}>
 *   Submit
 * </Button>
 * <Button variant="secondary" loading>
 *   Loading...
 * </Button>
 * ```
 */

import React from 'react'
import { Loader2 } from 'lucide-react'

/**
 * Button variant styles mapping
 */
const variantStyles = {
  primary: 'bg-go text-deep font-semibold hover:bg-go-strong active:bg-go-strong focus:ring-deep',
  secondary: 'bg-deep text-white font-semibold hover:bg-deep-2 active:bg-deep-2 focus:ring-deep',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100 active:bg-slate-200 focus:ring-slate-400 dark:text-slate-200 dark:hover:bg-slate-800',
  danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 focus:ring-red-500',
  outline: 'bg-tint text-slate-900 hover:bg-blue-100 active:bg-blue-200 focus:ring-deep',
} as const

/**
 * Button size styles mapping — md/lg meet 44px touch target guidance
 */
const sizeStyles = {
  sm: 'min-h-11 px-4 py-2 text-base gap-2',
  md: 'min-h-12 px-5 py-2 text-base gap-2',
  lg: 'min-h-14 px-7 py-3 text-lg gap-2',
} as const

/**
 * Icon size mapping based on button size
 */
const iconSizes = {
  sm: 14,
  md: 18,
  lg: 22,
} as const

/**
 * Button props interface
 */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style variant of the button */
  variant?: keyof typeof variantStyles
  /** Size of the button */
  size?: keyof typeof sizeStyles
  /** Whether the button is in a loading state */
  loading?: boolean
  /** Icon to display on the left side of the button */
  iconLeft?: React.ReactNode
  /** Icon to display on the right side of the button */
  iconRight?: React.ReactNode
  /** Full width button */
  fullWidth?: boolean
}

/**
 * Button component for user interactions
 *
 * @param props - Button props
 * @returns React component
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled = false,
      iconLeft,
      iconRight,
      fullWidth = false,
      children,
      className = '',
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-disabled={isDisabled}
        aria-busy={loading}
        className={`
          inline-flex items-center justify-center
          font-medium rounded-full whitespace-nowrap
          transition-all duration-200 ease-in-out
          focus:outline-hidden focus:ring-2 focus:ring-offset-2
          disabled:opacity-50 disabled:cursor-not-allowed
          ${variantStyles[variant]}
          ${sizeStyles[size]}
          ${fullWidth ? 'w-full' : ''}
          ${className}
        `}
        {...props}
      >
        {loading && <Loader2 size={iconSizes[size]} className="animate-spin shrink-0" aria-hidden="true" />}
        {!loading && iconLeft && (
          <span className="shrink-0" aria-hidden="true">
            {iconLeft}
          </span>
        )}
        <span className="truncate">{children}</span>
        {!loading && iconRight && (
          <span className="shrink-0" aria-hidden="true">
            {iconRight}
          </span>
        )}
      </button>
    )
  }
)

Button.displayName = 'Button'

export default Button

/** The page's main button: in the header on a computer, floating above the tabs on a phone. */
export const mainActionClass =
  'fixed bottom-[92px] right-4 z-20 min-h-14 shadow-lg lg:static lg:min-h-12 lg:shadow-none'
