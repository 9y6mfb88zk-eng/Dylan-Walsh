; Until version 7.1 the app was called JARVIS. An update removes that version's own shortcuts, which would point at a
; program that is no longer there. Your data, in %APPDATA%\JARVIS, is never touched.
!macro customInstall
  ${if} ${FileExists} "$DESKTOP\JARVIS.lnk"
    Delete "$DESKTOP\JARVIS.lnk"
  ${endif}
  ${if} ${FileExists} "$SMPROGRAMS\JARVIS.lnk"
    Delete "$SMPROGRAMS\JARVIS.lnk"
  ${endif}
!macroend
