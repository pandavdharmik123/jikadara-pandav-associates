import { createContext, useContext } from 'react';

/**
 * Input language mode for Form Builder Gujarati forms (Marriage Registration, Property Tax).
 *  - 'ghanshyam': inputs accept/display Ghanshyam/Nilkanth legacy keystrokes (default)
 *  - 'unicode'  : inputs provide Gujarati phonetic transliteration suggestions & store Unicode
 */
export const FormBuilderInputModeContext = createContext('ghanshyam');

export const useFormBuilderInputMode = () => useContext(FormBuilderInputModeContext);
