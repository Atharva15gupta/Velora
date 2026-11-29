// Max characters accepted in a single widget message (caps LLM cost per request).
export const MAX_WIDGET_MESSAGE_LENGTH = 4000;

// Max size of an uploaded knowledge-base file (matches the dashboard's drag-and-drop limit).
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// File types the knowledge-base importer can parse (see getDocument).
export const ALLOWED_UPLOAD_EXTENSIONS = [".pdf", ".txt", ".csv"];
