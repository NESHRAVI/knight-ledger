; Called by tauri.conf.json bundle.windows.nsis.installerHooks.
; Desktop + Start Menu shortcuts with knight-branded exe icon.
!macro NSIS_HOOK_PREINSTALL
!macroend

!macro NSIS_HOOK_POSTINSTALL
  CreateShortCut "$DESKTOP\Knight Ledger.lnk" "$INSTDIR\Knight Ledger.exe" "" "$INSTDIR\Knight Ledger.exe" 0
  CreateDirectory "$SMPROGRAMS\Knight Ledger"
  CreateShortCut "$SMPROGRAMS\Knight Ledger\Knight Ledger.lnk" "$INSTDIR\Knight Ledger.exe" "" "$INSTDIR\Knight Ledger.exe" 0
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Delete "$DESKTOP\Knight Ledger.lnk"
  Delete "$SMPROGRAMS\Knight Ledger\Knight Ledger.lnk"
  RMDir "$SMPROGRAMS\Knight Ledger"
  Delete "$DESKTOP\War Room.lnk"
  Delete "$SMPROGRAMS\War Room\War Room.lnk"
  RMDir "$SMPROGRAMS\War Room"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
!macroend