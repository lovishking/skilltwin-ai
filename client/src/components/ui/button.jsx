import React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'
const styles = cva('btn', {
  variants: {
    variant: {
      default: 'primary',
      secondary: 'secondary',
      ghost: 'ghost',
      danger: 'danger',
    },
    size: { default: '', icon: 'icon-btn' },
  },
  defaultVariants: { variant: 'default', size: 'default' },
})
export const Button = React.forwardRef(function Button(
  { asChild, variant, size, className, ...props },
  ref,
) {
  const Tag = asChild ? Slot : 'button'
  return (
    <Tag
      ref={ref}
      className={twMerge(styles({ variant, size }), className)}
      {...props}
    />
  )
})
