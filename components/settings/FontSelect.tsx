import React, { useMemo } from 'react';
import { useI18n } from '../../application/i18n/I18nProvider';
import { Combobox, type ComboboxOption } from '../ui/combobox';

interface SelectableFont {
  id: string;
  name: string;
  family: string;
}

interface FontSelectProps {
  value: string;
  fonts: SelectableFont[];
  onChange: (value: string) => void;
  className?: string;
  autoWidth?: boolean;
  disabled?: boolean;
  ariaLabel: string;
}

export const FontSelect: React.FC<FontSelectProps> = ({
  value,
  fonts,
  onChange,
  className,
  autoWidth = false,
  disabled,
  ariaLabel,
}) => {
  const { t } = useI18n();
  const selectedFont = fonts.find((font) => font.id === value);
  const options = useMemo<ComboboxOption[]>(() => fonts.map((font) => ({
    value: font.id,
    label: font.name,
    labelStyle: { fontFamily: font.family },
  })), [fonts]);
  const triggerStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!autoWidth) return undefined;
    const label = selectedFont?.name ?? '';
    let units = 0;
    for (const ch of label) {
      units += ch.charCodeAt(0) > 0x7f ? 2 : 1;
    }
    return {
      width: `clamp(12rem, calc(${Math.max(units, 12)}ch + 4.5rem), 26rem)`,
    };
  }, [autoWidth, selectedFont?.name]);

  return (
    <Combobox
      options={options}
      value={value}
      onValueChange={onChange}
      placeholder={t('common.searchPlaceholder')}
      emptyText={t('common.noResultsFound')}
      triggerClassName={className}
      triggerStyle={triggerStyle}
      inputStyle={{ fontFamily: selectedFont?.family }}
      disabled={disabled}
      clearable={false}
      selectValueOnFocus
      ariaLabel={ariaLabel}
    />
  );
};

export default FontSelect;
