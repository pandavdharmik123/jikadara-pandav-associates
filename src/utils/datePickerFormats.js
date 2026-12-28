const COMPACT_DATE_INPUT_FORMATS = ['DDMMYYYY', 'D/M/YYYY', 'D-M-YYYY'];
const DASH_AND_SLASH_FORMATS = ['DD/MM/YYYY', 'DD-MM-YYYY'];

/**
 * Returns an Ant Design DatePicker `format` list whose first entry controls
 * display formatting (`primaryFormat`) while also allowing compact digit-only
 * entry such as `10122026` (`DDMMYYYY`) and alternative `/` or `-` separators.
 */
export function getDatePickerFormats(primaryFormat = 'DD/MM/YYYY') {
  let extras;
  switch (primaryFormat) {
    case 'DD/MM/YYYY':
      extras = ['DDMMYYYY', 'DD-MM-YYYY', 'D/M/YYYY', 'D-M-YYYY'];
      break;
    case 'DD-MM-YYYY':
      extras = ['DDMMYYYY', 'DD/MM/YYYY', 'D-M-YYYY', 'D/M/YYYY'];
      break;
    case 'DD/MM/YY':
      extras = ['DDMMYYYY', 'DDMMYY', 'DD/MM/YYYY', 'DD-MM-YYYY', 'D/M/YY', 'D/M/YYYY'];
      break;
    case 'DD MMM YYYY':
      extras = ['DDMMYYYY', ...DASH_AND_SLASH_FORMATS, 'D/M/YYYY', 'D-M-YYYY'];
      break;
    case 'DD/MM/YYYY hh:mm A':
      extras = [
        'DDMMYYYY HHmm',
        'DDMMYYYY hhmm A',
        'DDMMYYYY',
        'DD-MM-YYYY hh:mm A',
        'DD/MM/YYYY HH:mm',
        'DD-MM-YYYY HH:mm',
        ...DASH_AND_SLASH_FORMATS,
      ];
      break;
    case 'MMM YYYY':
      extras = ['MMYYYY', 'MM/YYYY', 'MM-YYYY'];
      break;
    default:
      extras = [...COMPACT_DATE_INPUT_FORMATS, ...DASH_AND_SLASH_FORMATS];
      break;
  }

  return Array.from(new Set([primaryFormat, ...extras]));
}

export const DATE_PICKER_FORMATS = getDatePickerFormats('DD/MM/YYYY');
export const DASH_DATE_PICKER_FORMATS = getDatePickerFormats('DD-MM-YYYY');
export const SHORT_DATE_PICKER_FORMATS = getDatePickerFormats('DD/MM/YY');
export const LONG_DATE_PICKER_FORMATS = getDatePickerFormats('DD MMM YYYY');
export const DATETIME_PICKER_FORMATS = getDatePickerFormats('DD/MM/YYYY hh:mm A');
export const MONTH_PICKER_FORMATS = getDatePickerFormats('MMM YYYY');
