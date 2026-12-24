// What to say when something couldn't be saved.
export const failureText = (error) => (error.isTemporary
  ? "Dat lukt nu niet. Controleer je internetverbinding en probeer het zo nog eens."
  : "Dat lukte niet. Misschien heeft iemand anders net iets gewijzigd; probeer het nog eens.");
