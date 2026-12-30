/** The visitor asked their browser to spend less data: what nobody has asked for is not downloaded. */
export const savesData = (): boolean => "connection" in navigator && (navigator.connection as { saveData?: boolean } | undefined)?.saveData === true;
