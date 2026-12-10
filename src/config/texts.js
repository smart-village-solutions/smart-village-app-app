import appJson from '../../app.json';

export const texts = {
  giftSeries: {
    title: 'Geschenkserie',
    listTitle: 'Meine Geschenkserien',
    createTitle: 'Neue Geschenkserie',
    editTitle: 'Geschenkserie bearbeiten',
    missingEntry: 'Diese Geschenkserie ist nicht mehr vorhanden.',
    childDetails: 'Angaben zum Kind',
    reminderTime: 'Erinnerungszeitpunkt',
    onBirthday: 'Am Geburtstag',
    alsoOnBirthday: 'Zusätzlich am Geburtstag erinnern',
    editTiming: (name) => `Erinnerungszeitpunkt für ${name} ändern`,
    add: 'Neue Geschenkserie anlegen',
    empty: 'Es ist noch keine Geschenkserie angelegt.',
    nextBirthday: 'Nächster Geburtstag',
    ended: 'Für diese Geschenkserie stehen keine weiteren Geburtstage an.',
    firstNameRequired: 'Bitte einen Vornamen eingeben.',
    deleteTitle: 'Geschenkserie löschen?',
    deleteBody: (name) => `Die Geschenkserie für ${name} und ihre Erinnerungen werden gelöscht.`,
    deleteLabel: (name) => `Geschenkserie für ${name} löschen`,
    save: 'Speichern',
    remove: 'Löschen',
    retry: 'Erneut versuchen',
    storageError: 'Die Geschenkserien konnten nicht gelesen oder geändert werden.',
    permission: 'Bitte erlaube lokale Mitteilungen in den Systemeinstellungen.',
    limited:
      'Der Gerätespeicher für Mitteilungen ist begrenzt. Weitere Erinnerungen werden beim Öffnen der App ergänzt.',
    failed: 'Die Erinnerungen konnten nicht vollständig eingerichtet werden.',
    notificationTitle: 'Dein neues Geschenk liegt vor.',
    notificationBody:
      'Bitte erkundige dich bei der Ausgabestelle nach den Bedingungen für die Abholung.',
    disabled: 'Die Geschenkserie ist zurzeit nicht verfügbar.'
  },
  accessibilityLabels: {
    actions: {
      back: 'Zurück',
      calendarView: 'Kalenderansicht',
      call: 'Anrufen',
      cancel: 'Abbrechen',
      close: 'Schließen',
      copy: 'Kopieren',
      createNewComment: 'Neuen Kommentar verfassen',
      createNewPost: 'Neuen Beitrag verfassen',
      decreaseQuantity: 'Anzahl verringern',
      decreaseTextSize: 'Textgröße verkleinern',
      deleteAll: 'Alle löschen',
      deleteComment: 'Kommentar löschen',
      deleteDocument: 'Dokument löschen',
      deleteImage: 'Bild löschen',
      deleteMedium: 'Medium löschen',
      deletePost: 'Beitrag löschen',
      edit: 'Bearbeiten',
      editLocation: 'Standort bearbeiten',
      enterActivationCode: 'Aktivierungscode eingeben',
      finishEditing: 'Bearbeitung beenden',
      increaseQuantity: 'Anzahl erhöhen',
      increaseTextSize: 'Textgröße vergrößern',
      like: 'Gefällt mir',
      listView: 'Listenansicht',
      loadMore: 'Mehr laden',
      loadPreviousComments: 'Frühere Kommentare laden',
      nextCarouselItem: 'Nächstes Bild im Bilderkarussell',
      nextDay: 'Nächster Tag',
      openAddress: 'Adresse öffnen',
      openAccessibilitySettings: 'Barrierefreiheit öffnen',
      openDocument: 'Dokument öffnen',
      openLink: 'Link öffnen',
      openPdf: 'PDF öffnen',
      openRoutePlanner: 'Routenplaner öffnen',
      openScanner: 'Scanner öffnen',
      openSettings: 'Einstellungen öffnen',
      pausePlayback: 'BilderkarussellWiedergabe pausieren',
      previousMonth: 'Vorheriger Monat',
      previousCarouselItem: 'Vorheriges Bild im Bilderkarussell',
      previousDay: 'Vorheriger Tag',
      redeemVoucher: 'Gutschein einlösen',
      registerNow: 'Jetzt registrieren',
      reportProfile: 'Profil melden',
      scrollToTop: 'Nach oben scrollen',
      search: 'Suchen',
      nextMonth: 'Nächster Monat',
      selectAnswer: 'Antwort auswählen',
      selectDate: 'Datum auswählen',
      sendComment: 'Kommentar senden',
      sendEmail: 'E-Mail senden',
      sendFeedback: 'Feedback senden',
      showAll: 'Alle anzeigen',
      showAllPosts: 'Alle Beiträge anzeigen',
      showAnswers: 'Antworten anzeigen',
      showApplicants: 'Bewerber anzeigen',
      showLess: 'Weniger anzeigen',
      showMembers: 'Mitglieder anzeigen',
      showOnMap: 'Auf Karte anzeigen',
      showParticipants: 'Teilnehmer anzeigen',
      showVersionInfo: 'Versionsinformationen anzeigen',
      startPlayback: 'Bilderkarussell Wiedergabe starten',
      toggleCommunication: 'Kommunikation ein-/ausklappen',
      toggleLinks: 'Links ein-/ausklappen',
      unlike: 'Gefällt mir nicht mehr',
      whatIsAugmentedReality: 'Was ist Augmented Reality',
      writeAnswer: 'Antwort verfassen',
      answers: 'Antworten'
    },
    checkbox: {
      active: 'ausgewählt',
      inactive: 'nicht ausgewählt'
    },
    dropDownMenu: {
      closed: 'geschlossen',
      open: 'geöffnet'
    },
    menuItem: {
      active: 'aktiviert',
      inactive: 'nicht aktiviert'
    },
    searchInputIcons: {
      delete: 'Suche löschen',
      search: 'Suche'
    },
    secureInputIcons: {
      invisible: 'Kennwort verstecken',
      visible: 'Kennwort sichtbar machen'
    },
    tabs: {
      active: 'geöffnet',
      inactive: 'geschlossen'
    }
  },
  accessibilityModal: {
    description:
      'Passe die Barrierefreiheits-Optionen direkt im aktuellen Bildschirm an. Die Änderungen werden sofort gespeichert.',
    title: 'Barrierefreiheit'
  },
  appIntro: {
    continue: 'Weiter',
    skip: 'Überspringen'
  },
  augmentedReality: {
    arInfoScreen: {
      header: 'Was is AR?',
      loadingError:
        'Es gibt ein Problem mit der Verbindung. Bitte versuchen Sie es später noch einmal.',
      settingsButton: 'AR-Einstellungen'
    },
    arShowScreen: {
      backNavigationErrorOnScreenRecord:
        'Bitte beende die Videoaufzeichnung, bevor Sie zurückkehren.',
      objectLoadErrorAlert:
        'Beim Laden des 3D-Objekts ist ein Problem aufgetreten. Bitte versuchen Sie es erneut.',
      screenRecordingCompleted: 'Die Aufnahme wurde erfolgreich in Ihrer Galerie gespeichert.',
      viroRecordingError: {
        0: 'Bei der Bildschirmaufzeichnung ist ein Fehler aufgetreten.',
        1: 'Bitte erlauben Sie die Aufnahme von Videos/Screenshots.',
        2: 'Bei der Initialisierung der Bildschirmaufzeichnung ist ein Fehler aufgetreten.',
        3: 'Beim Speichern der Datei ist ein Fehler aufgetreten.',
        4: 'Ihr System zeichnet bereits auf.',
        5: 'Ihr System kann derzeit nicht aufzeichnen.'
      }
    },
    artworkDetailScreen: {
      downloadAndLookAtArt: 'Downloaden & AR Kunst gucken',
      lookAtArt: 'AR Kunst gucken',
      header: 'AR-Kunstwerk'
    },
    cancel: 'Abbrechen',
    filter: {
      mapView: 'Kartenansicht',
      listView: 'Listenansicht'
    },
    hide: 'Ausblenden',
    invalidModelError: 'Das 3D-Modell konnte nicht richtig geladen werden.',
    loadingArtworks: 'Kunstwerke laden',
    modalHiddenAlertMessage:
      'Das Herunterladen der Dateien ist noch im Gange. Bitte warten Sie, bis der Download komplett abgeschlossen ist, da ansonsten Probleme mit den heruntergeladenen Dateien auftreten können.',
    modalHiddenAlertTitle: 'Hinweis',
    ok: 'OK',
    wait: 'Warten',
    whatIsAugmentedReality: 'Was ist Augmented Reality (AR)?',
    worksOfArt: 'Kunstwerke'
  },
  backToTop: 'zurück nach oben',
  bus: {
    authority: {
      accessibility: 'Barrierefreiheit',
      elevator: 'Aufzug vorhanden',
      openingTime: 'Öffnungszeiten',
      paymentMethod: 'Zahlungsweise',
      paymentMethods: 'Zahlungsdaten',
      transportation: 'Verkehrsanbindung',
      wheelchairAccessible: 'Rollstuhlgerecht'
    },
    categoryFilter: {
      label: 'Lebenslage'
    },
    emptyStates: {
      lifeSituations:
        'Für diese Lebenslage sind derzeit keine Unterkategorien oder Leistungen verfügbar.',
      lifeSituationsNested: 'Diese Lebenslage konnte derzeit nicht geladen werden.',
      lifeSituationsRoot: 'Die Lebenslagen konnten derzeit nicht geladen werden.',
      search: 'Die Suchergebnisse konnten derzeit nicht geladen werden.',
      services: 'Die Dienstleistungen konnten derzeit nicht geladen werden.'
    },
    employees: 'Ansprechpartner',
    initialFilter: {
      aToZ: 'A-Z',
      lifeSituations: 'Lebenslagen',
      top10: 'Meistgesucht',
      search: 'Suche'
    },
    locationFilter: {
      error: 'Die Ortssuche ist derzeit nicht verfügbar.',
      label: 'Ort',
      loading: 'Orte werden geladen...',
      minSearchLength: 'Bitte gib mindestens 3 Zeichen ein.',
      noResults: 'Keine Orte gefunden.',
      resetTo: (areaName) => `Auf ${areaName} zurücksetzen`,
      searchPlaceholder: 'Ort suchen'
    },
    textSearch: {
      label: 'Dienstleistung',
      placeholder: 'Was suchst du?'
    }
  },
  bookmarks: {
    bookmarks: 'Lesezeichen',
    noBookmarksinCategory:
      'In dieser Kategorie wurden noch keine Einträge für die Lesezeichenliste markiert. Sobald etwas markiert wurde, wird es hier zu finden sein!',
    noBookmarksYet:
      'Es wurde noch nichts für die Lesezeichenliste markiert. Sobald etwas markiert wurde, wird es hier zu finden sein!',
    showAll: 'Alle anzeigen'
  },
  calendarExport: {
    abort: 'Abbrechen',
    body: 'Um ein Event zu erstellen, müssen Sie den Kalenderzugriff erlauben.',
    errorBody: 'Beim Exportieren des Kalendereintrags ist ein Fehler aufgetreten.',
    errorTitle: 'Fehler',
    settings: 'Einstellungen',
    title: 'Hinweis'
  },
  calendarToggle: {
    calendar: 'Kalender',
    list: 'Liste'
  },
  categoryList: {
    intro: ''
  },
  categoryTitles: {
    pointsOfInterest: 'Orte',
    tours: 'Touren'
  },
  chatbot: {
    configurationMissing:
      'Chatbot-Konfiguration nicht verfügbar. Bitte kontaktieren Sie den Administrator.',
    connecting: 'Verbindung wird hergestellt...',
    connectionError: 'Verbindungsfehler. Bitte versuchen Sie es erneut.',
    connectionSetupError: 'Fehler beim Verbinden zum Chatbot.',
    defaultPlaceholder: 'Nachricht eingeben...',
    disconnected: 'Verbindung unterbrochen.',
    headerButtonAccessibilityHint: 'Setzt die Konversation zurück und startet neu',
    headerButtonAccessibilityLabel: 'Chatbot zurücksetzen',
    offline: 'Keine Internetverbindung. Der Chatbot ist offline nicht verfügbar.',
    reconnectFailed: 'Verbindung konnte nicht wiederhergestellt werden.',
    retry: 'Erneut versuchen',
    retryHint: 'Tippen, um die Verbindung erneut herzustellen',
    sendError: 'Fehler beim Senden der Nachricht.'
  },
  citySelection: {
    alerts: {
      cancel: 'Abbrechen',
      ok: 'OK',
      resetAlertMessage: 'Möchten Sie den ausgewählten Ort wirklich zurücksetzen?',
      resetAlertTitle: 'Ort zurücksetzen'
    },
    emptyMessage: 'Orte nicht verfügbar',
    next: 'Weiter'
  },
  close: 'Schließen',
  commercial: {
    commercial: 'Angebot',
    commercials: 'Angebote'
  },
  components: {
    search: 'Suche starten',
    map: 'Eigenen Standort verwenden?',
    sueReportProgress: (step, ofStep) => `Schritt ${step} von ${ofStep}`,
    sueStatus: {
      inactive: 'Inaktiver Status:',
      active: 'Aktiver Status:'
    }
  },
  constructionSites: {
    noInformationGiven: 'Derzeit sind zu keinen Baustellen Informationen vorhanden.'
  },
  consul: {
    abort: 'Abbrechen',
    answer: 'Antwort',
    collapse: 'Ausblenden',
    comment: 'Kommentar',
    commentAnswerButton: 'Antwort veröffentlichen',
    commentDeleteAlertBody:
      'Sind Sie sicher? Diese Aktion wird den Kommentar löschen. Das Löschen kann nicht rückgängig gemacht werden.',
    commentEmptyError: 'Sie können keine leeren Kommentare absenden.',
    commentLabel: 'Schreiben Sie einen Kommentar',
    comments: 'Kommentare',
    delete: 'Löschen',
    documents: 'Unterlagen',
    draft: 'Entwurf',
    email: 'E-Mail',
    emailError: 'E-Mail muss korrekt ausgefüllt werden',
    emailInvalid: 'E-Mail ungültig',
    errorLoadingUser: 'Beim Laden Ihrer Daten ist ein Fehler aufgetreten.',
    locationTitle: 'Lage',
    login: 'Anmelden',
    loginAllFieldsRequiredBody:
      'Damit die Anmeldung abgesendet werden kann, muss das Formular vollständig ausgefüllt sein.',
    loginAllFieldsRequiredTitle: 'Hinweis',
    loginFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    loginFailedTitle: 'Fehler bei der Anmeldung',
    loginTitle: 'Anmelden',
    logoutAlertBody: 'Möchten Sie sich wirklich abmelden?',
    name: 'Benutzername',
    next: 'Weiter',
    noResponse: 'Keine Rückmeldung',
    noVotes: 'Keine Bewertungen',
    ok: 'OK',
    password: 'Passwort',
    passwordConfirmation: 'Passwort bestätigen',
    passwordDoNotMatch: 'Passwörter stimmen nicht überein',
    passwordError: 'Passwort muss ausgefüllt werden',
    passwordForgotten: 'Passwort vergessen',
    passwordLengthError: 'Das Passwort sollte mindestens 8 Zeichen lang sein',
    pollFinished: 'Diese Umfrage wurde beendet.',
    pollUserAnswer:
      'Sie haben bereits an der Umfrage teilgenommen. Falls Sie erneut abstimmen, wird Ihre Wahl überschrieben.',
    privacyChecked: 'Mit der Registrierung akzeptieren Sie die',
    privacyCheckLink: 'allgemeinen Nutzungsbedingungen',
    privacyCheckRequireBody: 'Bitte bestätigen Sie die Nutzungsvereinbarung.',
    privacyCheckRequireTitle: 'Hinweis',
    proposalAlready: 'Sie haben diesen Vorschlag bereits unterstützt.',
    publishProposalBold: 'Herzlichen Glückwunsch! Sie haben den ersten Schritt gemacht.\n',
    publishProposalButton: 'Vorschlag veröffentlichen',
    publishProposalRegular: 'Überprüfen und teilen Sie Ihren Vorschlag.\n',
    register: 'Registrieren',
    registrationFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    registrationFailedTitle: 'Fehler bei der Registrierung',
    registrationPrivacyLink: 'Datenschutzerklärung.',
    registrationPrivacyText:
      'Ich bin damit einverstanden, dass meine Angaben gespeichert werden. Weitere Informationen unter:',
    registrationTitle: 'Registrieren',
    response: 'Rückmeldung',
    responses: 'Rückmeldungen',
    serverErrorAlertBody: 'Bitte versuchen Sie es später erneut.',
    serverErrorAlertTitle: 'Fehler',
    settingsButtonTitle: 'Einstellungen öffnen',
    show: 'Anzeigen',
    showPDF: 'PDF anzeigen',
    submittingCommentButton: 'Kommentar wird gesendet',
    support: 'Unterstützen',
    supportNeed: 'Unterstützungen benötigt',
    supportProposalAlertBody: 'Sie unterstützen nun diesen Vorschlag.',
    supportProposalAlertTitle: 'Erfolgreich',
    supports: 'Unterstützer*innen',
    tags: 'Stichworte',
    usernameError: 'Benutzername muss ausgefüllt werden',
    usernameOrEmailError: 'Benutzername oder E-Mail muss ausgefüllt werden',
    usernameOrEmail: 'Benutzername oder E-Mail',
    vote: 'Stimme',
    votes: 'Stimmen',
    startNew: {
      categoriesTitle: 'Kategorien',
      deleteAttributesAlertTitle: 'Hinweis',
      deleteAttributesButtonText: 'Löschen',
      descriptionShortError: 'ist zu kurz (minimum 10 Zeichen)',
      documentDeleteAlertBody:
        'Sind Sie sicher, dass Sie dieses Dokument löschen möchten? \n Diese Aktion kann nicht rückgängig gemacht werden!',
      documentSizeError: 'Das ausgewählte Dokument darf maximal 3 MB groß sein.',
      documentTypeAndSizeError:
        'Der ausgewählte Inhaltstyp wird leider nicht unterstützt. Es wird nur PDF akzeptiert. Das ausgewählte Dokument darf maximal 3 MB groß sein.',
      documentTypeError:
        'Der ausgewählte Inhaltstyp wird leider nicht unterstützt. Es wird nur PDF akzeptiert.',
      editButtonLabelOnDetailScreen: 'Bearbeiten',
      emptyError: 'darf nicht leer sein',
      generalDataUploadError:
        'Beim Hochladen des Fotos oder Dokuments ist ein Problem aufgetreten. Bitte überprüfen.',
      imageDeleteAlertBody: 'Möchtest du das Bild löschen?',
      imageSizeError: 'Das ausgewählte Bild darf maximal 1 MB groß sein.',
      imageTypeAndSizeError:
        'Der ausgewählte Inhaltstyp wird leider nicht unterstützt. Es wird nur JPG akzeptiert. Das ausgewählte Bild darf maximal 1 MB groß sein.',
      imageTypeError:
        'Der ausgewählte Inhaltstyp wird leider nicht unterstützt. Es wird nur JPG akzeptiert.',
      newDebateDescriptionLabel: 'Initialer Debattenbeitrag',
      newDebateStartButtonLabel: 'Eine Diskussion starten',
      newDebateTagLabel: 'Trennen Sie die Tags mit einem Komma (,)',
      newDebateTitleLabel: 'Title der Diskussion',
      newProposalDocumentAddButtonTitle: 'Dokument hinzufügen',
      newProposalDocumentAddInfoText:
        'Sie können maximal 3 Dokumente des folgenden Inhalttyps hochladen: pdf, bis zu 3 MB pro Datei.',
      newProposalDocumentAddTitle: 'Dokumente',
      newProposalDescriptionLabel: 'Vorschlagstext',
      newProposalExternesVideoUrlLabel: 'Externe Video-URL',
      newProposalImageAddButtonTitle: 'Bild hinzufügen',
      newProposalImageAddInfoText:
        'Sie können ein Bild des folgenden Formats hochladen: jpg, bis zu 1 MB.',
      newProposalImageAddTitle: 'Aussagekräftiges Bild',
      newProposalStartButtonLabel: 'Vorschlag erstellen',
      newProposalSummaryLabel: 'Zusammenfassung Vorschlag',
      newProposalTagInfoLabel:
        'Diesen Vorschlag markieren. Sie können aus vorgeschlagenen Kategorien wählen oder Ihre eigenen hinzufügen.',
      newProposalTagLabel: 'Trennen Sie die Tags mit einem Komma (,)',
      newProposalTitleLabel: 'Titel des Vorschlages',
      proposalSummaryInfo: '(maximal 200 Zeichen)',
      proposalTagInfo:
        '(Diesen Vorschlag markieren. Sie können aus vorgeschlagenen Kategorien wählen oder Ihre eigenen hinzufügen.)',
      proposalVideoUrlInfo: '(Füge einen YouTube- oder Vimeo-Link hinzu)',
      tags: 'Tags',
      termsOfServiceLabel: 'Ich stimme den Datenschutzbestimmungen und den',
      termsOfServiceLinkLabel: 'allgemeinen Nutzungsbedingungen zu',
      titleShortError: 'ist zu kurz (minimum 4 Zeichen)',
      updateButtonDisabledLabel: 'Bitte warten...',
      updateButtonLabel: 'Speichern'
    },
    homeScreen: {
      account: 'Konto',
      debates: 'Diskussionen',
      general: 'Allgemein',
      logout: 'Ausloggen',
      myComments: 'Meine Kommentare',
      myDebates: 'Meine Diskussionen',
      myProposals: 'Meine Vorschläge',
      personal: 'Persönlich',
      proposals: 'Vorschläge',
      settings: 'Einstellungen',
      voting: 'Abstimmungen'
    },
    sorting: {
      highestRated: 'Am besten bewertet',
      mostActive: 'Aktivste',
      newest: 'Neuste'
    },
    filter: {
      current: 'Offen',
      expired: 'Abgelaufen'
    }
  },
  dataProvider: {
    more: 'Mehr von',
    partner: 'Partner',
    showAll: 'Alle anzeigen'
  },
  dateTimePicker: {
    cancel: 'Abbrechen',
    ok: 'Ok'
  },
  deadline: {
    deadline: 'Fristen- und Aktionsmeldung',
    deadlines: 'Fristen- und Aktionsmeldungen'
  },
  defectReport: {
    usePosition: 'Meine aktuelle Position verwenden',
    useMap: 'Auf der Karte auswählen',
    locationUnavailable:
      'Standort konnte nicht ermittelt werden. Bitte erneut versuchen oder auf der Karte auswählen.',
    continueWithoutLocation: 'Ohne Standortangabe fortfahren',
    abort: 'Abbrechen',
    alerts: {
      error: 'Es ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut.',
      hint: 'Hinweis',
      termsOfService: 'Bitte akzeptieren Sie die Datenschutzbestimmungen.'
    },
    categoryName: 'Kategorie',
    defectReport: 'Mängelmeldung',
    defectReports: 'Mängelmeldungen',
    emptyTitle: 'Im Moment gibt es nichts zu sehen. Bitte versuchen Sie es später noch einmal.',
    inputCheckbox:
      'Mit dem Absenden des Hinweises bestätigen Sie, dass Sie unsere Datenschutzbestimmungen gelesen haben und diese anerkennen.',
    inputDescription: 'Beschreibung',
    inputErrorText: 'muss ausgefüllt werden',
    inputMail: 'Ihre E-Mail',
    inputMessage: 'Ihre Nachricht',
    inputName: 'Ihr Name',
    inputPhone: 'Ihre Telefonnummer',
    inputTitle: 'Titel',
    invalidMail: '-Adresse ist nicht gültig.',
    optional: 'Die folgenden Angaben sind freiwillig:',
    send: 'Senden',
    successScreen: {
      entry:
        'Wir werden uns Ihrem Anliegen annehmen, den Sachverhalt prüfen und gegebenenfalls notwendige Maßnahmen einleiten.',
      header: 'Vielen Dank für Ihre Meldung'
    },
    wait: 'Bitte warten...'
  },
  detailTitles: {
    consul: {
      debate: 'Diskussion',
      comment: 'Kommentar',
      poll: 'Abstimmung',
      proposal: 'Vorschlag'
    },
    eventRecord: 'Veranstaltung',
    conversation: 'Unterhaltungen',
    newsItem: 'Nachricht',
    pointOfInterest: 'Ort',
    volunteer: {
      additional: 'Ganz praktisch',
      conversation: 'Unterhaltung',
      eventRecord: 'Veranstaltung',
      group: 'Gruppe/Verein',
      member: 'Mitglied',
      task: 'Aufgabe',
      user: 'Profil'
    },
    voucher: 'Gutschein',
    tour: 'Tour'
  },
  detailActions: {
    remember: '{{title}} merken',
    rememberFallback: 'Merken',
    share: '{{title}} teilen',
    shareFallback: 'Teilen'
  },
  dropdownFilter: {
    category: 'Kategorie',
    city: 'Ort auswählen',
    dataProvider: 'Datenquellenauswahl',
    location: 'Ort'
  },
  encounter: {
    birthDate: 'Geburtsdatum',
    cameraPermissionMissing:
      'Zum Scannen eines QR-Codes wird die Berechtigung benötigt, die Kamera zu nutzen.',
    changeErrorBody: 'Beim Speichern der Änderungen ist ein Fehler aufgetreten!',
    changeSuccessBody: 'Das Speichern der Änderungen war erfolgreich!',
    changeSuccessTitle: 'Erfolg',
    changeWarningAbort: 'Abbrechen',
    changeWarningBody: 'Wenn die Daten geändert werden, wird deine Verifizierung aufgehoben!',
    changeWarningOk: 'Trotzdem ändern',
    changeWarningTitle: 'Achtung',
    dataTitle: 'Meine Daten',
    encounterId: 'Fahrten-ID',
    errorLoadingUser: 'Beim Laden deiner Daten ist ein Fehler aufgetreten.',
    errorScanBody: 'Beim Scannen des QR-Codes ist ein Fehler aufgetreten.',
    firstName: 'Vorname',
    history: 'Fahrthistorie',
    homeTitle: 'Hello, Welcome, Bienvenu',
    lastName: 'Name',
    myData: 'Meine Daten & Fahrthistorie',
    newEncounter: 'Neue Fahrt',
    newEncounterSuccess: 'Eine neue Fahrt wurde erfolgreich angelegt.',
    noHistoryYet: 'Es gibt noch keine Fahrthistorie, du bist noch nicht gefahren.',
    notVerified: 'Nicht verifiziert',
    phone: 'Telefonnummer',
    photoPlaceholder: { first: 'Foto', second: 'hochladen' },
    profilePhoto: 'Profilfoto',
    register: 'Registrieren',
    registerNow: 'Zur Registrierung',
    registrationAllFieldsRequiredBody:
      'Damit die Registrierung abgesendet werden kann, muss das Formular vollständig ausgefüllt sein.',
    registrationAllFieldsRequiredTitle: 'Hinweis',
    registrationFailedBody: 'Bei der Registrierung ist ein Fehler aufgetreten.',
    registrationFailedTitle: 'Fehler',
    registrationHint: 'Bitte gib deine persönlichen Daten an:',
    registrationPrivacyLink: 'Datenschutzerklärung.',
    registrationPrivacyText:
      'Ich bin damit einverstanden, dass meine Angaben gespeichert werden. Weitere Informationen unter:',
    registrationTitle: 'Registrieren',
    saveChanges: 'Änderungen speichern',
    scanAgain: 'Erneut scannen',
    scannerSubTitle: 'Scanne den QR-Code deines Fahrers',
    scannerTitle: 'Neue Fahrt',
    status: 'Verifikationsstatus',
    supportId: 'Support-ID',
    toCategory: 'Zu den Mitfahrbänken',
    verified: 'Verifiziert'
  },
  empty: {
    categoryList:
      'Schade, es wurden keine passenden Einträge in dieser Kategorie gefunden. Bitte eine Unterkategorie wählen oder zu einem späteren Zeitpunkt erneut versuchen.',
    content:
      'Schade, es wurde kein passender Inhalt gefunden, bitte zu einem späteren Zeitpunkt erneut versuchen.',
    list: 'Schade, es wurden keine passenden Einträge gefunden, bitte zu einem späteren Zeitpunkt erneut versuchen.'
  },
  errors: {
    image: {
      processingBody:
        'Das Bild konnte nicht verarbeitet werden. Bitte wählen Sie ein anderes Bild.',
      body: 'Es fehlt die Berechtigung Bilder aus der Medienbibliothek auszuwählen.',
      cameraBody: 'Es fehlt die Berechtigung, die Kamera zu nutzen.',
      cancel: 'Abbrechen',
      openSettings: 'Einstellungen öffnen',
      save: 'Speichern',
      saveBody: 'Es fehlt die Berechtigung zum Speichern in der Medienbibliothek.',
      saveConfirmBody: 'Möchten Sie das aufgenommene Foto in Ihrer Medienbibliothek speichern?',
      title: 'Hinweis'
    },
    errorTitle: 'Fehler',
    noData: 'Bitte überprüfen Sie Ihre Internetverbindung.',
    unexpected: 'Es ist ein unerwarteter Fehler aufgetreten.'
  },
  eventRecord: {
    appointments: 'Termine',
    appointmentsShowMoreButton: 'Mehr anzeigen',
    description: 'Beschreibung',
    details: 'Details',
    filterByDailyEvents: 'Nur tagesaktuelle anzeigen',
    operatingCompany: 'Veranstalter',
    prices: 'Preise'
  },
  eventSuggestionScreen: {
    alert: {
      title: 'Veranstaltungsvorschlag',
      message: 'Vielen Dank für Ihren Vorschlag!',
      ok: 'OK'
    },
    eventInfo: 'Informationen zur Veranstaltung',
    eventOwnerInfo: 'Kontaktangaben des Veranstalters'
  },
  feedbackLink: 'Feedback',
  feedbackScreen: {
    alert: {
      errorMessage: 'Beim Senden ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut.',
      errorTitle: 'Feedback konnte nicht gesendet werden',
      title: 'Feedback',
      message: 'Vielen Dank für Ihr Feedback!',
      ok: 'OK'
    },
    checkboxTitle: 'Ich bin mit dem Speichern meiner Daten einverstanden.',
    diagnosticInformationHints: {
      permissions: 'Die Diagnose zeigt den aktuellen Status der App-Berechtigungen.',
      pushInformation:
        'Für die Push-Diagnose werden die App-Einstellung und der Status des Push-Tokens berücksichtigt.',
      pushInformationAndroid:
        'Für die Push-Diagnose werden die App-Einstellung, der Status des Push-Tokens und der konfigurierte Push-Kanal berücksichtigt.',
      systemInformation: 'Die Diagnose enthält Angaben zum Gerät und Betriebssystem.',
      wasteConfiguration:
        'Zu den Abfall-Erinnerungen werden der Zustand des Push-Schalters sowie die gewählte Adresse, Abfallarten und Erinnerungszeiten aufgeführt.',
      wasteDisruptionNotifications:
        'Bei den Störungshinweisen wird ausgewiesen, ob sie für den eigenen oder für alle Abholorte aktiviert sind.',
      wasteReminderScheduling:
        'Die lokale Planung wird anhand von Status, Anzahl und Terminen der vorgesehenen Abfall-Erinnerungen dokumentiert.'
    },
    inputsLabel: {
      address: 'Veranstaltungsort',
      checkbox: 'Ich bin mit dem Speichern meiner Daten einverstanden.',
      description: 'Beschreibung',
      email: 'E-Mail',
      eventName: 'Veranstaltungsname',
      includeDiagnosticInformation: 'Diagnoseinformationen mitsenden',
      message: 'Ihre Mitteilung',
      name: 'Name',
      phone: 'Telefon',
      requiredFields: '* Pflichtfelder'
    },
    inputsErrorMessages: {
      address: 'Bitte geben Sie den Veranstaltungsort ein.',
      checkbox: 'Bitte bestätigen Sie, dass Sie mit dem Speichern Ihrer Daten einverstanden sind.',
      description: 'Bitte geben Sie eine Beschreibung ein.',
      email: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.',
      eventName: 'Bitte geben Sie den Namen des Veranstalters ein',
      hint: 'Hinweis',
      message: 'Bitte geben Sie eine Mitteilung ein.',
      name: 'Bitte geben Sie Ihren Namen ein.'
    },
    sendButton: {
      disabled: 'Bitte warten...',
      enabled: 'Senden'
    }
  },
  filter: {
    date: 'Datum',
    header: 'Filter',
    hideFilter: 'Filter ausblenden',
    filter: 'Filtern',
    resetFilter: 'Zurücksetzen',
    result: 'Ergebnis',
    results: 'Ergebnisse',
    showFilter: 'Filter anzeigen',
    search: 'Suche Gruppen anhand ihrer Beschreibung',
    settings: 'Filtereinstellungen',
    sorting: {
      alphabetical: 'Alphabetisch',
      createdAtLatestFirst: 'Neueste zuerst',
      createdAtOldestFirst: 'Älteste zuerst',
      date: 'Neueste',
      requestedDatetime: 'Erstelldatum',
      score: 'Beste',
      status: 'Status',
      title: 'Betreff',
      updatedDatetime: 'Änderungsdatum'
    }
  },
  homeButtons: {
    events: 'Alle Veranstaltungen anzeigen',
    news: 'Alle Nachrichten anzeigen',
    pointsOfInterest: 'Alle Orte und Touren anzeigen'
  },
  homeTitles: {
    about: 'Über die App',
    buttons: 'Wichtig & Nützlich',
    events: 'Termine',
    pointsOfInterest: 'Orte und Touren',
    service: 'Service'
  },
  homeCategoriesNews: {
    categoryTitle: 'Nachrichten',
    categoryTitleDetail: 'Nachricht'
  },
  job: {
    employmentType: 'Art der Anstellung: ',
    job: 'Stellenanzeige',
    jobs: 'Stellenanzeigen'
  },
  locationOverview: {
    list: 'Listenansicht',
    map: 'Kartenansicht',
    noSelection: 'Bitte wählen Sie eine Markierung aus.'
  },
  floorPlan: {
    configError: 'Die Konfiguration für den Lageplan ist ungültig.',
    emptyPins: 'Keine Orte im Lageplan vorhanden.',
    fallbackDescription: 'Für diesen Ort sind noch keine weiteren Informationen hinterlegt.',
    floorAccessibilityHint: 'Wechselt zu diesem Stockwerk.',
    floorChanged: (title) => `${title} ausgewählt.`,
    listAccessibilityLabel: 'Orte im Lageplan',
    listView: 'Liste',
    listViewAccessibilityHint: 'Zeigt alle Orte des Lageplans als Liste.',
    listViewAccessibilityLabel: 'Listenansicht öffnen',
    linkedContent: 'Verknüpfung',
    openLinkedContent: 'Verknüpften Inhalt öffnen',
    reset: 'Reset',
    resetAccessibilityHint: 'Setzt Zoom und Position des Lageplans zurück.',
    resetAccessibilityLabel: 'Planansicht zurücksetzen',
    selected: 'ausgewählt',
    svgError: 'Der Lageplan konnte nicht geladen werden.',
    svgFallback: 'Es ist kein SVG für den Lageplan hinterlegt.',
    svgView: 'Plan',
    svgViewAccessibilityHint: 'Zeigt den interaktiven Lageplan.',
    svgViewAccessibilityLabel: 'Planansicht öffnen',
    typeLabels: {
      info: 'Information',
      room: 'Raum',
      service: 'Service',
      warning: 'Hinweis'
    }
  },
  lunch: {
    noOffers: 'Für dieses Datum sind derzeit keine Gerichte verfügbar.',
    showAll: 'Alle Gastro-Angebote anzeigen'
  },
  map: {
    noGeoLocations: 'Zu den angegebenen Orten gibt es leider keine Geodaten.'
  },
  navigationTitles: {
    home: 'Übersicht'
  },
  noticeboard: {
    abort: 'Abbrechen',
    addImages: 'Bilder hinzufügen',
    addDocuments: 'Dokumente hinzufügen',
    addImage: 'Bild hinzufügen',
    alerts: {
      ageMax: 'Das Höchstalter beträgt 99 Jahre.',
      ageMin: 'Das Mindestalter beträgt 18 Jahre.',
      dateDifference: (requestedDateDifference) =>
        `Bitte wählen Sie eine maximale Laufzeit von ${requestedDateDifference} Monaten.`,
      delete: 'Wollen Sie diesen Eintrag wirklich löschen?',
      deleteButton: 'Löschen',
      deleteConversation: 'Wollen Sie diese Unterhaltung wirklich löschen?',
      departureDateAfterEndDate: 'Das Abfahrtsdatum kann nicht nach dem Ende der Laufzeit liegen.',
      documentHint: (count) => `ⓘ Es können bis zu ${count} Dokumente hochgeladen werden.`,
      documentSizeError: (size) => `Das ausgewählte Dokument darf maximal ${size} groß sein.`,
      documentsSizeError: (size) => `Die ausgewählten Dokumente dürfen maximal ${size} groß sein.`,
      documentUploadError: 'Beim Hochladen des Dokuments ist ein Fehler aufgetreten.',
      error: 'Bitte versuche es erneut.',
      hint: 'Hinweis',
      imageHint: (count) => `ⓘ Es können bis zu ${count} Bilder hochgeladen werden.`,
      imageSizeError: (size) => `Das ausgewählte Bild darf maximal ${size} groß sein.`,
      imagesSizeError: (size) => `Die ausgewählten Bilder dürfen maximal ${size} groß sein.`,
      imageUploadError: 'Beim Hochladen des Bildes ist ein Fehler aufgetreten.',
      carpoolType: 'Bitte wählen Sie die Art Ihres Inserats aus.',
      noticeboardType: 'Bitte wählen Sie den Typ Ihres Eintrags aus.',
      termsOfService: 'Bitte stimmen Sie der Verarbeitung Ihrer Daten zu.'
    },
    all: 'Alles',
    backToConversation: 'Zurück zur Unterhaltung',
    carpoolFrequency: {
      oneTime: 'Einmalig',
      regularly: 'Regelmäßig'
    },
    carpoolType: {
      Biete: 'Ich biete eine Mitfahrgelegenheit an',
      Suche: 'Ich suche eine Mitfahrgelegenheit'
    },
    categoryNames: {
      neighbourlyHelp: 'Nachbarschaftshilfe',
      offer: 'Angebote',
      search: 'Gesuche'
    },
    chooseFromGallery: 'Galerie öffnen',
    close: 'Schließen',
    delete: 'Löschen',
    departureAddress: 'Abfahrtsadresse',
    departureDate: 'Abfahrtsdatum',
    description: 'Beschreibung',
    details: 'Details',
    documents: 'Dokumente',
    documentsInfo:
      'Du kannst maximal 3 Dokumente des folgenden Inhalttyps hochladen: pdf, bis zu 3 MB pro Datei.',
    drivingDays: 'Fahrttage',
    drivingFrequency: 'Fahrtenhäufigkeit',
    duration: 'Laufzeit',
    edit: 'Bearbeiten',
    editButton: 'Anzeige ändern',
    emptyTitle: 'Im Moment gibt es nichts zu sehen. Bitte versuchen Sie es später noch einmal.',
    expiryDate: 'Ablaufdatum',
    images: 'Aussagekräftiges Bild',
    inputAge: 'Alter',
    inputAgeError: 'Alter muss eine Zahl sein',
    inputAvailablePlaces: 'Verfügbare Mitfahrplätze',
    inputAvailablePlacesError: 'Verfügbare Mitfahrplätze müssen eine Zahl sein',
    inputCarBrand: 'Automarke',
    inputCarColor: 'Farbe des Fahrzeugs',
    inputCheckbox: 'Einverständnis zur Datenverarbeitung',
    inputComments: 'Kommentare / Besondere Infos',
    inputDate: (requestedDateDifference) => `Laufzeit (max. ${requestedDateDifference} Monate)`,
    inputDepartureAddress: 'Startadresse',
    inputDepartureCity: 'Ort',
    inputDepartureDate: 'Abfahrtsdatum',
    inputDepartureStreet: 'Straße/Hausnummer',
    inputDepartureTime: 'Abfahrtszeit',
    inputDepartureZip: 'Postleitzahl',
    inputDepartureZipError: 'Postleitzahl muss eine fünfstellige Zahl sein',
    inputDescription: 'Beschreibung',
    inputDestinationAddress: 'Zieladresse',
    inputDestinationCity: 'Ort',
    inputDestinationStreet: 'Straße/Hausnummer',
    inputDestinationZip: 'Postleitzahl',
    inputDestinationZipError: 'Postleitzahl muss eine fünfstellige Zahl sein',
    inputErrorText: 'muss ausgefüllt werden',
    inputLicensePlate: 'Kennzeichen',
    inputMail: 'E-Mail',
    inputMessage: 'Nachricht',
    inputName: 'Angezeigter Name',
    inputPhoneNumber: 'Telefonnummer',
    inputPrice: 'Preis',
    inputPriceType: ' ',
    inputPriceTypePlaceholder: 'Währung oder Zusatz',
    inputTitle: 'Anzeigentitel',
    invalidMail: '-Adresse ist nicht gültig.',
    member: 'Anbieter',
    myNoticeboard: 'Meine Anzeige',
    noticeboard: 'Angebote & Gesuche',
    publicationDate: 'Erscheinungsdatum',
    selectCarpoolType: 'Art des Inserats',
    selectDrivingDays: 'Fahrttage auswählen',
    selectNoticeboardType: 'Bitte wählen',
    send: 'Senden',
    sendButton: 'Anzeige erstellen',
    sendCarpool: 'Fahrt anbieten',
    successScreen: {
      application: 'Ihre Nachricht wurde gesendet.',
      entry:
        'Vielen Dank für Ihren Eintrag. \n \nWir prüfen Ihre Angaben. Ihr Eintrag wird in Kürze veröffentlicht.',
      entryProfile: 'Ihre Anzeige wurde veröffentlicht.',
      header: 'Vielen Dank'
    },
    takePhoto: 'Bild aufnehmen',
    toConversation: 'Zur Unterhaltung',
    toRelated: 'Zu der zugehörigen Anzeige',
    weekday: {
      friday: 'Freitag',
      monday: 'Montag',
      saturday: 'Samstag',
      sunday: 'Sonntag',
      thursday: 'Donnerstag',
      tuesday: 'Dienstag',
      wednesday: 'Mittwoch'
    },
    writeMessage: 'Unterhaltung starten'
  },
  participationProject: {
    categories: 'Kategorien',
    categoryCount: (count) => `${count} ${count === 1 ? 'Eintrag' : 'Einträge'}`,
    calendarExport: 'Termin speichern',
    capacity: 'Kapazität',
    completedCount: (count) => `${count} beendet`,
    contact: 'Kontakt',
    date: 'Zeitraum',
    email: 'E-Mail',
    empty: 'Keine Beteiligungen gefunden.',
    featuredProjects: 'Besonders interessant',
    instance: 'Mandant',
    location: 'Ort',
    no: 'Nein',
    openProject: 'Beteiligung öffnen',
    openStreetMap: 'Auf OpenStreetMap anzeigen',
    organizer: 'Veranstalter',
    overview: 'Übersicht',
    participationProject: 'Beteiligung',
    participationProjects: 'Beteiligungen',
    phone: 'Telefon',
    portalHint:
      'Weitere Informationen und Beteiligungsmöglichkeiten finden Sie im Beteiligungsportal.',
    registrationRequired: 'Anmeldung erforderlich',
    showAll: 'Alle Beteiligungen ansehen',
    statistics: 'Statistik',
    status: 'Status',
    statusFilter: 'Status auswählen',
    statuses: {
      active: 'Aktiv',
      announced: 'Ankündigung',
      completed: 'Abgeschlossen',
      ended: 'Beendet',
      recently_ended: 'Kürzlich beendet',
      empty: 'Ohne Status'
    },
    tags: 'Schlagworte',
    theme: 'Thema',
    time: 'Uhrzeit',
    type: 'Beteiligungsart',
    updatedAt: 'Aktualisiert am',
    publishedAt: 'Veröffentlicht am',
    yes: 'Ja'
  },
  oparl: {
    agendaItem: {
      agendaItem: 'Tagesordnungspunkt',
      agendaItems: 'Tagesordnungspunkte',
      auxiliaryFile: 'Dateianhänge',
      consultation: 'Beratung',
      isPublic: 'Ja',
      isNotPublic: 'Nein',
      license: 'Lizenz: ',
      meeting: 'Termin',
      name: 'Bezeichnung:',
      number: 'Tagesordnungsnr.:',
      public: 'Öffentlich:',
      resolutionFile: 'Beschluss (Datei)',
      resolutionText: 'Beschluss:',
      result: 'Ergebnis:'
    },
    body: {
      agendaItem: 'Tagesordnungspunkte',
      ags: 'Amtlicher Gemeindeschlüssel:',
      body: 'Körperschaft',
      classification: 'Art der Körperschaft:',
      consultation: 'Beratungen',
      equivalent: 'Siehe auch',
      file: 'Dateien',
      legislativeTerm: 'Wahlperioden',
      license: 'Lizenz: ',
      licenseValidSince: 'Lizenz gültig seit: ',
      location: 'Ort:',
      locationList: 'Orte',
      meeting: 'Sitzungen',
      memberships: 'Mitgliedschaften',
      name: 'Name:',
      oparlSince: 'Nutzt OParl seit: ',
      organization: 'Gruppierungen',
      paper: 'Drucksachen',
      person: 'Personen',
      rgs: 'Regionalschlüssel:',
      system: 'OParl System',
      website: 'Website: '
    },
    consultation: {
      agendaItem: 'Tagesordungspunkt',
      authoritative: 'Beschluss wird/wurde gefasst: ',
      consultation: 'Beratung',
      consultationLong: 'Beratung einer Drucksache',
      consultations: 'Beratungen',
      isAuthoritative: 'Ja',
      isNotAuthoritative: 'Nein',
      license: 'Lizenz: ',
      meeting: 'Sitzung',
      organization: 'Gremium',
      organizations: 'Gremien',
      paper: 'Drucksache',
      role: 'Rolle oder Funktion der Beratung: '
    },
    contactSection: {
      name: 'Name: ',
      email: 'Email: '
    },
    dateSection: {
      date: 'Datum:',
      ended: 'Endete am: ',
      ends: 'Endet am: ',
      started: 'Begann am: ',
      starts: 'Beginnt am: '
    },
    file: {
      accessUrl: 'Zugangs-URL: ',
      agendaItems: 'Tagesordnungspunkte',
      date: 'Datum:',
      derivativeFile: 'Abgeleitete Dateien',
      downloadUrl: 'Download-URL: ',
      externalServiceUrl: 'Externer-URL: ',
      file: 'Datei',
      fileLicense: 'Dateilizenz:',
      fileName: 'Dateiname:',
      files: 'Dateien',
      license: 'Lizenz: ',
      masterFile: 'Ursprungsdatei',
      meetings: 'Zugehörige Sitzungen',
      mimeType: 'Dateityp:',
      name: 'Bezeichnung:',
      sha1Checksum: 'SHA1-Prüfsumme: ',
      sha512Checksum: 'SHA512-Prüfsumme: ',
      size: 'Dateigröße:',
      text: 'Textrepräsentation:',
      urls: 'URLs'
    },
    keywords: 'Schlagworte: ',
    legislativeTerm: {
      license: 'Lizenz: ',
      name: 'Bezeichnung:',
      partOfBody: 'Körperschaft',
      legislativeTerm: 'Wahlperiode',
      legislativeTerms: 'Wahlperioden'
    },
    location: {
      bodies: 'Körperschaften',
      description: 'Beschreibung: ',
      license: 'Lizenz: ',
      locality: 'Ort:',
      location: 'Ort',
      locations: 'Orte',
      meeting: 'Sitzungen',
      organization: 'Gruppierungen',
      papers: 'Drucksachen',
      persons: 'Personen',
      postalCode: 'PLZ:',
      room: 'Raum:',
      streetAddress: 'Straße/Nr.:'
    },
    meeting: {
      action: 'Aktionen',
      agendaItem: 'Tagesordnungspunkte',
      auxiliaryFile: 'Dateianhänge',
      cancelled: 'Dieser Termin wurde abgesagt.',
      conference: 'Konferenz',
      invitation: 'Einladung',
      license: 'Lizenz',
      location: 'Sitzungsort:',
      meeting: 'Sitzung',
      meetings: 'Sitzungen',
      meetingState: 'Status',
      name: 'Name:',
      organization: 'Gruppierungen',
      participant: 'Teilnehmer',
      resultsProtocol: 'Ergebnisprotokoll',
      verbatimProtocol: 'Wortprotokoll'
    },
    membership: {
      endDate: 'Ende:',
      hasNoVotingRight: 'Nein',
      hasVotingRight: 'Ja',
      license: 'Lizenz: ',
      membership: 'Mitgliedschaft',
      memberships: 'Mitgliedschaften',
      onBehalfOf: 'Vertritt:',
      organization: 'Gruppierung:',
      person: 'Person:',
      role: 'Rolle:',
      startDate: 'Beginn:',
      votingRight: 'Stimmrecht:'
    },
    modifiedSection: {
      created: 'Erstellt am: ',
      modified: 'Zuletzt bearbeitet am: ',
      deleted:
        'Dieses Dokument wurde als gelöscht markiert und enthält somit möglicherweise nicht mehr alle oder keine Daten.'
    },
    organization: {
      body: 'Körperschaft:',
      classification: 'Art:',
      consultation: 'Beratungen',
      endDate: 'Auflösung:',
      externalBody: 'Entspricht der Körperschaft',
      license: 'Lizenz: ',
      location: 'Ort:',
      meeting: 'Sitzungen',
      membership: 'Mitgliedschaften',
      name: 'Name:',
      organization: 'Gruppierung',
      organizations: 'Gruppierungen',
      organizationType: 'Kategorie:',
      post: 'Vorgesehene Positionen: ',
      startDate: 'Gründung:',
      subOrganizationOf: 'Untergruppierung von',
      website: 'Website: '
    },
    overview: {
      calendar: 'Termine',
      title: 'Rathausinfos',
      organizations: 'Organisationen',
      persons: 'Personen',
      search: 'Schlagwortsuche'
    },
    paper: {
      auxiliaryFile: 'Weitere Dateien',
      body: 'Körperschaft',
      consultation: 'Beratungen',
      date: 'Datum:',
      license: 'Lizenz: ',
      location: 'Orte',
      mainFile: 'Hauptdatei',
      name: 'Name:',
      originatorOrganization: 'Urheberorganizationen',
      originatorPerson: 'Urheber',
      paper: 'Drucksache',
      papers: 'Drucksachen',
      paperType: 'Art:',
      reference: 'Referenz:',
      relatedPaper: 'Inhaltich verwandt',
      subOrdinatedPaper: 'Untergeordnete Drucksachen',
      superOrdinatedPaper: 'Übergeordnete Drucksachen',
      underDirectionOf: 'Federführung'
    },
    personList: {
      chooseAnOrg: 'Organisation wählen'
    },
    person: {
      affix: 'Namenszusatz:',
      body: 'Körperschaft',
      email: 'Email:',
      faction: 'Fraktion:',
      familyName: 'Familienname:',
      formOfAddress: 'Anrede:',
      gender: 'Geschlecht:',
      givenName: 'Vorname:',
      license: 'Lizenz: ',
      life: 'Leben: ',
      lifeSource: 'Quelle zu Lebensangaben: ',
      location: 'Ort',
      membership: 'Mitgliedschaften',
      name: 'Name:',
      person: 'Person',
      persons: 'Personen',
      phone: 'Telefon:',
      status: 'Status:',
      title: 'Titel:'
    },
    search: {
      searchTerm: 'Suchbegriff eingeben'
    },
    system: {
      body: 'Körperschaften',
      license: 'Lizenz: ',
      name: 'Name:',
      oparlVersion: 'OParl Version:',
      otherOparlVersion: 'Andere OParl Versionen: ',
      product: 'Server Software: ',
      system: 'OParl System',
      vendor: 'Softwareanbieter: ',
      website: 'Website: '
    },
    webRepresentation: 'Webversion: '
  },
  placeholder: {
    homeSectionButton: 'Filter ändern',
    homeSectionTitle: (title) => `Keine ${title} vorhanden.`,
    homeSectionSubtitle: 'Haben Sie alle Quellen abgewählt?'
  },
  pointOfInterest: {
    availableVehicles: 'Verfügbare Fahrzeuge',
    departureTimes: 'Abfahrtszeiten',
    departureTimesShowMoreButton: 'Mehr anzeigen',
    description: 'Beschreibung',
    filterByOpeningTime: 'Nur aktuell geöffnete anzeigen',
    loadMoreVouchers: 'Mehr anzeigen',
    location: 'Karte',
    navigationWithoutAddress: 'Route planen',
    noAvailableVehicles: 'Im Moment ist kein Fahrzeug verfügbar',
    openingTime: 'Öffnungszeiten',
    operatingCompany: 'Anbieter',
    overview: 'Übersicht',
    priceFree: 'kostenlos',
    prices: 'Preise',
    routePlanner: 'Zum Routenplaner bbnavi',
    routeTypes: {
      bus: 'Bus',
      cableCar: 'Kabelstraßenbahn',
      ferry: 'Fähre',
      funicular: 'Luftseilbahn',
      metro: 'U-Bahn',
      monoRail: 'Einschienenbahn',
      railway: 'Bahn',
      subway: 'Standseilbahn',
      tram: 'Tram',
      trolleyBus: 'Oberleitungsbus'
    },
    showLunches: 'Zum aktuellen Gastro-Angebot',
    status: 'Status',
    today: 'Heute',
    vouchers: 'Aktuelle Angebote',
    vouchersMore: 'Weitere Angebote',
    yourPosition: 'Ihre Position'
  },
  profile: {
    abort: 'Abbrechen',
    alreadyRegistered: 'Sie sind schon registriert? ',
    back: 'Zurück',
    birthday: 'Geburtsdatum',
    birthdayInvalid: 'Mindestalter nicht erreicht',
    birthdayPlaceholder: 'Mindestalter: 18 Jahre',
    city: 'Ort',
    createContentTitle: 'Welche Art von Inhalten wollen Sie erstellen?',
    deleteProfile: 'Meine Daten löschen',
    deleteProfileAlertTitle: 'Anfrage',
    deleteProfileAlertMessage: 'Die Anfrage zur Löschung deiner Daten wurde erfolgreich versendet.',
    deleteProfileConsent: 'Ich bin mit dem Löschen meiner Daten einverstanden.',
    deleteProfileConsentOptIn:
      'Bitte bestätigen Sie, dass Sie mit dem Löschen Ihrer Daten einverstanden sind.',
    deleteProfileSubject: 'Anfrage zur Löschung des Nutzerprofils',
    editMail: 'E-Mail-Adresse ändern',
    editPassword: 'Passwort ändern',
    editPasswordAlertMessage:
      'Falls die eingegebene E-Mail-Adresse in unserem System existiert, erhalten Sie in Kürze eine E-Mail mit weiteren Anweisungen.',
    editPasswordAlertTitle: 'Passwort ändern',
    editPasswordLabel:
      'Geben Sie Ihre registrierte E-Mail-Adresse ein, um den Prozess zum Ändern Ihres Passworts zu starten.',
    editProfile: 'Profil aktualisieren',
    email: 'E-Mail-Adresse',
    emailConfirmation: 'Neue E-Mail-Adresse bestätigen',
    emailCurrent: 'Aktuelle E-Mail-Adresse',
    emailDoNotMatch: 'E-Mail-Adressen stimmen nicht überein',
    emailError: 'E-Mail-Adresse muss korrekt ausgefüllt werden',
    emailInvalid: 'E-Mail-Adresse ungültig',
    emailNew: 'Neue E-Mail-Adresse',
    enterCode: 'Code eingeben',
    firstName: 'Vorname',
    firstnameError: 'Vorname muss ausgefüllt werden',
    flag: 'Melden',
    flagProfile: 'Anbieter melden',
    flagProfileAlertDoneTitle: 'Vielen Dank',
    flagProfileAlertDoneMessage: 'Anbieter wurde erfolgreich gemeldet.',
    flagProfileAlertMessage: 'Sind Sie sicher, dass Sie diesen Anbieter jetzt melden möchten?',
    flagProfileSubject: 'Nutzerprofil melden',
    forms: {
      abort: 'Abbrechen',
      addContact: 'Kontakt hinzufügen',
      addImages: 'Bild hinzufügen',
      addLinks: 'Link hinzufügen',
      addOpeningHours: 'Öffnungszeit hinzufügen',
      addPriceInformation: 'Preiskategorie hinzufügen',
      address: 'Adresse',
      categories: 'Kategorien',
      categoriesPlaceholder: 'Wählen Sie hier eine oder mehrere Kategorien aus',
      city: 'Ort',
      cityError: 'Der Ort muss ausgefüllt werden',
      cityPlaceholder: 'Geben Sie hier einen Ort ein',
      contacts: {
        deleteButtonAccessibility: 'Kontakt löschen',
        email: 'E-Mail',
        emailPlaceholder: 'Geben Sie hier eine E-Mail-Adresse ein',
        fax: 'Fax',
        faxPlaceholder: 'Geben Sie hier eine Faxnummer ein',
        firstname: 'Vorname',
        firstnamePlaceholder: 'Geben Sie hier einen Vornamen ein',
        name: 'Name',
        namePlaceholder: 'Geben Sie hier einen Namen ein',
        phone: 'Telefon',
        phonePlaceholder: 'Geben Sie hier eine Telefonnummer ein',
        surname: 'Nachname',
        surnamePlaceholder: 'Geben Sie hier einen Nachnamen ein',
        title: 'Kontakt',
        url: 'URL',
        urlPlaceholder: 'Geben Sie hier eine URL ein',
        urlText: 'Linktext (wird ggf. statt der URL angezeigt)',
        urlTextPlaceholder: 'Geben Sie hier einen Linktext ein'
      },
      contentCreateSuccessAlertMessage: 'Die Erstellung des Inhalts war erfolgreich.',
      contentCreateSuccessAlertTitle: 'Erfolg',
      contentUpdateSuccessAlertMessage: 'Die Bearbeitung des Inhalts war erfolgreich.',
      contentUpdateSuccessAlertTitle: 'Erfolg',
      contentImageUploadErrorAlertMessage:
        'Beim Hochladen eines Bildes ist ein Fehler aufgetreten.',
      contentImageUploadErrorAlertTitle: 'Fehler',
      coordinates: 'Geo-Koordinaten',
      date: 'Veröffentlichungsdatum',
      datePlaceholder: 'Wählen Sie ein Veröffentlichungsdatum aus',
      description: 'Beschreibung',
      descriptionError: 'Die Beschreibung muss ausgefüllt werden',
      descriptionPlaceholder: 'Geben Sie hier eine Beschreibung ein',
      endDate: 'Enddatum',
      endDatePlaceholder: 'Wählen Sie ein Enddatum aus',
      endTime: 'Endzeit',
      endTimePlaceholder: 'Wählen Sie eine Endzeit aus',
      eventContact: 'Ansprechpartner für die Veranstaltung',
      eventDate: 'Veranstaltungsdatum',
      eventLocation: 'Veranstaltungsort',
      eventRepeatableDescription:
        'Erstellen Sie eine Veranstaltungsserie, indem Sie die gewünschten Wiederholungen festlegen.',
      eventRepeatableTitle: 'Veranstaltungsserie erstellen',
      eventTitle: 'Veranstaltungsname',
      eventTitleError: 'Der Veranstaltungsname muss ausgefüllt werden',
      eventTitlePlaceholder: 'Geben Sie hier einen Veranstaltungsnamen ein',
      images: 'Bilder',
      isRepeatable: 'Veranstaltung wiederholen',
      linkGroup: {
        deleteButtonAccessibility: 'Link löschen',
        description: 'Linktext',
        descriptionPlaceholder: 'Geben Sie hier einen Linktext ein',
        source: 'Quelle',
        title: 'Link',
        url: 'URL',
        urlPlaceholder: 'Geben Sie hier eine URL ein'
      },
      links: 'Links',
      name: 'Name',
      nameError: 'Der Name muss ausgefüllt werden',
      namePlaceholder: 'Geben Sie hier einen Namen ein',
      openingHours: 'Öffnungszeiten',
      openingHourGroup: {
        closed: 'Geschlossen',
        day: 'Wochentag',
        dayPlaceholder: 'Wählen Sie einen Wochentag aus',
        deleteButtonAccessibility: 'Öffnungszeit löschen',
        description: 'Beschreibung',
        descriptionPlaceholder: 'Geben Sie hier eine Beschreibung ein',
        endDate: 'Enddatum',
        endTime: 'Endzeit',
        isOpen: 'Geöffnet?',
        open: 'Geöffnet',
        startDate: 'Startdatum',
        startTime: 'Startzeit',
        title: 'Öffnungszeit'
      },
      postcode: 'Postleitzahl',
      postcodeError: 'Die Postleitzahl muss ausgefüllt werden',
      postcodePlaceholder: 'Geben Sie hier eine Postleitzahl ein',
      priceInformation: {
        amount: 'Preis',
        amountPlaceholder: 'Geben Sie hier einen Preis ein',
        deleteButtonAccessibility: 'Preiskategorie löschen',
        description: 'Beschreibung',
        descriptionPlaceholder: 'Geben Sie hier eine Beschreibung ein',
        title: 'Preiskategorie'
      },
      priceInformations: 'Preise',
      pushNotificationCheckbox: 'sende eine Push-Notification',
      pushNotificationConfirmMessage:
        'Sind Sie sicher, dass alle Angaben vollständig und korrekt sind? Wenn ein Veröffentlichungsdatum in der Zukunft angegeben wurde, hat dies keinen Einfluss auf die Push-Notification. Push-Notifications werden immer sofort nach dem Speichern der Nachricht versendet.',
      pushNotificationConfirmTitle: 'Hinweis',
      pushNotificationDescription:
        'Nach dem Erstellen dieser Nachricht kann eine Push-Notification an alle registrierten Geräte gesendet werden, mit dem Hinweis auf diese Nachricht. Aktivieren Sie dazu vor dem Speichern das folgende Kontrollkästchen. Bitte nutzen Sie diese Funktion sparsam, um die Aufmerksamkeit der Kunden nicht zu sehr zu beanspruchen.',
      pushNotificationTitle: 'Push-Notification',
      regionName: 'Ortsbezeichnung',
      regionNameError: 'Die Ortsbezeichnung muss ausgefüllt werden',
      regionNamePlaceholder: 'Geben Sie hier eine Ortsbezeichnung ein',
      renewalInterval: 'Wiederholungsintervall',
      renewalIntervalDaily: 'Tag(e)',
      renewalIntervalMonthly: 'Monat(e)',
      renewalIntervalPlaceholder: 'Wählen Sie ein Wiederholungsintervall aus',
      renewalIntervalWeekly: 'Woche(n)',
      renewalIntervalYearly: 'Jahr(e)',
      repeatInterval: 'Jede/Alle',
      repeatIntervalError: 'Das Wiederholungsintervall muss ausgefüllt werden',
      repeatIntervalPlaceholder: 'Geben Sie hier ein Intervall in Tagen ein',
      repeatUntilDate: 'Wiederholen bis',
      repeatUntilDatePlaceholder: 'Wählen Sie ein Enddatum für die Wiederholung aus',
      save: 'Speichern',
      send: 'Senden',
      startDate: 'Startdatum',
      startDatePlaceholder: 'Wählen Sie ein Startdatum aus',
      startTime: 'Startzeit',
      startTimePlaceholder: 'Wählen Sie eine Startzeit aus',
      street: 'Straße',
      streetError: 'Die Straße muss ausgefüllt werden',
      streetPlaceholder: 'Geben Sie hier eine Straße ein',
      subTitle: 'Einleitung',
      subTitleError: 'Der Teaser muss ausgefüllt werden',
      subTitlePlaceholder: 'Geben Sie hier einen Teaser ein',
      text: 'Text',
      textError: 'Der Text muss ausgefüllt werden',
      textPlaceholder: 'Geben Sie hier einen Text ein',
      title: 'Überschrift',
      titleError: 'Die Überschrift muss ausgefüllt werden',
      titlePlaceholder: 'Geben Sie hier eine Überschrift ein'
    },
    gender: 'Anrede',
    hint: 'Hinweis',
    invalidMail: '-Addresse ist keine gültige E-Mail-Adresse.',
    invalidUrl: '-URL ist keine gültige URL',
    lastName: 'Nachname',
    lastnameError: 'Nachname muss ausgefüllt werden',
    login: 'Anmelden',
    loginFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    loginFailedTitle: 'Fehler bei der Anmeldung',
    loginTitle: 'Login',
    logout: 'Abmelden',
    myContent: 'Meine Inhalte',
    myContentEmpty: 'Sie haben noch keine Inhalte erstellt.',
    myContentNews: 'Nachrichten',
    createContentEditorial: 'Redaktioneller Inhalt',
    createContentNoticeboard: 'Schwarzes Brett',
    logoutAlertBody: 'Möchten Sie sich wirklich abmelden?',
    next: 'Weiter',
    notYetRegistered: 'Sie sind noch nicht registriert? ',
    ok: 'OK',
    password: 'Passwort',
    passwordConfirmation: 'Passwort bestätigen',
    passwordDoNotMatch: 'Passwörter stimmen nicht überein',
    passwordError: 'Passwort muss ausgefüllt werden',
    passwordForgotten: 'Passwort vergessen?',
    passwordLengthError: 'Das Passwort sollte mindestens 8 Zeichen lang sein',
    postcode: 'Postleitzahl',
    postcodeMinLength: 'Postleitzahl muss mindestens 5 Zeichen lang sein',
    privacyChecked: 'Mit der Registrierung akzeptieren Sie die ',
    privacyCheckLink: 'Datenschutzbestimmungen',
    privacyCheckRequireBody: 'Bitte bestätigen Sie die Datenschutzbestimmungen.',
    privacyCheckRequireTitle: 'Hinweis',
    register: 'Registrieren',
    registrationAllFieldsRequiredBody:
      'Damit die Registrierung abgesendet werden kann, muss das Formular vollständig ausgefüllt sein.',
    registrationAllFieldsRequiredTitle: 'Hinweis',
    registrationFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    registrationFailedTitle: 'Fehler bei der Registrierung',
    registrationPrivacyLink: 'Datenschutzerklärung.',
    registrationPrivacyText:
      'Ich bin damit einverstanden, dass meine Angaben gespeichert werden. Weitere Informationen unter:',
    registrationTitle: 'Registrieren',
    resetPasswordAlertMessage:
      'Falls die eingegebene E-Mail-Adresse in unserem System existiert, erhalten Sie in Kürze eine E-Mail mit weiteren Anweisungen.',
    resetPasswordAlertTitle: 'Passwort zurücksetzen',
    resetPasswordLabel:
      'Geben Sie Ihre registrierte E-Mail-Adresse ein, um den Prozess zum Zurücksetzen Ihres Passworts zu starten.',
    resetPasswordTitle: 'Passwort zurücksetzen',
    send: 'Absenden',
    settings: 'Einstellungen',
    signInAgainBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    signInAgainTitle: 'Fehler bei der Anmeldung. Bitte noch einmal versuchen.',
    streetAndHouseNumber: 'Straße und Hausnummer',
    token: 'Code',
    tokenError: 'Code muss ausgefüllt werden',
    update: 'Profil aktualisieren',
    updateMail: 'E-Mail-Adresse ändern',
    updatePassword: 'Passwort ändern',
    updateProfileFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    updateProfileFailedTitle: 'Profil konnte nicht aktualisiert werden',
    showUpdateEmailSuccessAlertBody:
      'Ihr Profil wurde erfolgreich aktualisiert. Bitte bestätigen Sie Ihre E-Mail-Adresse und melden Sie sich mit der neuen E-Mail-Adresse erneut an.',
    showUpdateSuccessAlertBody: 'Ihr Profil wurde erfolgreich aktualisiert.',
    showUpdateSuccessAlertTitle: 'Erfolg',
    termsOfUseChecked: 'Mit der Registrierung akzeptieren Sie die ',
    termsOfUseLink: 'Nutzungsbedingungen',
    termsOfUseCheckRequireBody: 'Bitte bestätigen Sie die Nutzungsbedingungen.',
    termsOfUseCheckRequireTitle: 'Hinweis',
    termsAndConditionsAlertTitle: 'Hinweis',
    termsAndConditionsAlertMessage:
      'Ohne die Bestätigung unserer Datenschutzhinweise können Sie die App leider nicht nutzen. Wir behandeln Ihre Daten dabei stets vertraulich und mit höchster Sorgfalt. Falls Sie die App nutzen möchten, folgen Sie bitte dem Button.',
    termsAndConditionsAlertOk: 'Zur Bestätigung'
  },
  eventReminders: {
    title: 'Veranstaltungserinnerungen',
    categoryEmpty: 'Es sind keine Veranstaltungskategorien verfügbar.',
    categoriesLoading: 'Veranstaltungskategorien werden geladen.',
    categoriesUnavailable: 'Veranstaltungskategorien können derzeit nicht geladen werden.',
    reminderScope: 'Erinnerungsumfang',
    singleScope: 'Nur dieser Termin',
    categoryScope: 'Alle Veranstaltungen einer Kategorie',
    selectCategory: 'Kategorie auswählen',
    categoryName: (name) => `Kategorie: ${name}`,
    categoryCreate: 'Kategorie abonnieren',
    categoryEdit: 'Kategorie-Abo bearbeiten',
    categoryNotifications: 'Erinnerungen für diese Kategorie',
    categoryOn: 'An',
    categoryRemove: 'Kategorie-Abo deaktivieren',
    categoryConfirmRemove:
      'Möchten Sie dieses Kategorie-Abo und die zugehörigen Erinnerungen deaktivieren?',
    categoryUpdateHint: 'Neue Termine und Terminänderungen werden beim Öffnen der App übernommen.',
    categoryPreviewLoading: 'Passende Termine werden geladen.',
    categoryPreviewUnavailable: 'Vorschau derzeit nicht verfügbar.',
    categoryPreviewCount: (count) => {
      if (!count) return 'Keine passenden Termine in der Vorschau.';
      if (count === 1) return '1 passender Termin in der Vorschau.';
      return `${count} passende Termine in der Vorschau.`;
    },
    categoryNext: (when) => `Nächste Erinnerung: ${when}`,
    categorySyncedAt: (when) => `Letzter erfolgreicher Abgleich: ${when}`,
    categorySyncPending: 'Datenabgleich steht aus.',
    categorySyncFailed: 'Datenabgleich derzeit nicht möglich.',
    categoryPlanned: (count) => {
      if (!count) return 'Derzeit keine Erinnerungen geplant.';
      if (count === 1) return '1 Erinnerung geplant.';
      return `${count} Erinnerungen geplant.`;
    },
    categoryNotPlanned: (count) =>
      count === 1
        ? '1 Erinnerung konnte noch nicht geplant werden.'
        : `${count} Erinnerungen konnten noch nicht geplant werden.`,
    categoryCoverage: (when) => `Bestätigte Planung bis ${when}`,
    categoryNoCoverage: 'Derzeit keine bestätigte Planungsabdeckung.',
    categoryLeadTime: 'Vorlauf',
    categoryStartTime: 'Zum Veranstaltungsbeginn, ohne Startzeit um 12:00 Uhr.',
    categorySameDayTime: 'Eine Stunde vor Veranstaltungsbeginn, ohne Startzeit um 12:00 Uhr.',
    categoryFixedTime: 'Feste Uhrzeit',
    categoryAutomaticTime: 'Automatisch',
    categoryExclude: 'Für diesen Termin nicht erinnern',
    categoryIncludeAgain: 'Kategorie-Erinnerungen wieder zulassen',
    action: 'Erinnern',
    edit: 'Erinnerung bearbeiten',
    bookmarkRemove: 'Aus Merkliste entfernen',
    bookmarkRemoveConfirmation:
      'Beim Entfernen werden alle einzelnen Push-Erinnerungen für diese Veranstaltung deaktiviert.',
    pushToggle: 'Push-Benachrichtigungen',
    close: 'Schließen',
    paused: 'Erinnerung deaktiviert.',
    save: 'Speichern',
    cancel: 'Abbrechen',
    occurrence: 'Termin auswählen',
    selectOccurrence: 'Bitte wählen Sie den Termin aus, an den Sie erinnert werden möchten.',
    oneDay: 'Einen Tag vorher',
    daysBefore: 'Tage vorher',
    sameDay: 'Am Veranstaltungstag',
    custom: 'Benutzerdefiniert',
    leadTime: 'Tag(e) vor Veranstaltung',
    time: 'Uhrzeit',
    changeTime: 'Uhrzeit ändern',
    noTime: 'Ohne feste Beginnzeit',
    empty: 'Sie haben keine aktiven Einzelerinnerungen.',
    notificationTitle: 'Veranstaltungserinnerung',
    openedOccurrence: (when) => `Termin aus der Erinnerung: ${when}`,
    unavailable:
      'Der Termin ist derzeit nicht verfügbar. Prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.',
    invalid: 'Wählen Sie einen zukünftigen Zeitpunkt vor Beginn der Veranstaltung.',
    capacity:
      'Derzeit ist kein Platz für diese Erinnerung verfügbar. Ihre Einstellung bleibt gespeichert.',
    permission: 'Benachrichtigungen sind derzeit deaktiviert.',
    systemPermission: 'Aktivieren Sie Benachrichtigungen in den Systemeinstellungen.',
    appPermission: 'Aktivieren Sie Push-Benachrichtigungen in den App-Einstellungen.',
    appSettings: 'App-Einstellungen öffnen',
    systemSettings: 'Systemeinstellungen öffnen',
    failed: 'Die Änderung konnte auf diesem Gerät nicht bestätigt werden.',
    review: 'Der Erinnerungszeitpunkt ist ungültig. Bitte prüfen Sie die Einstellung.',
    elapsed: 'Der Erinnerungszeitpunkt ist verstrichen.'
  },
  pushNotifications: {
    abort: 'Abbrechen',
    approve: 'Jetzt einschalten',
    activationFailed:
      'Push-Benachrichtigungen konnten nicht aktiviert werden. Versuchen Sie es erneut.',
    permissionMissingBody: 'Bitte überprüfen Sie Ihre Benachrichtigungseinstellungen im System.',
    permissionMissingTitle: 'Hinweis',
    permissionRequiredBody:
      'Diese Funktion benötigt die Berechtigung Ihnen Benachrichtigungen zu schicken.',
    settings: 'Einstellungen'
  },
  screenTitles: {
    about: 'Menü',
    appSettings: 'App-Einstellungen',
    chatbot: 'Chatbot',
    constructionSite: 'Baustelle',
    consul: {
      login: 'Anmelden',
      register: 'Registrieren',
      home: 'Consul'
    },
    encounterHome: 'Mitfahrbank',
    events: 'Veranstaltungen',
    eventSuggestion: 'Veranstaltungsvorschlag',
    favorites: 'Favoriten',
    feedback: 'Feedback',
    floorPlan: 'Lageplan',
    home: appJson.expo.name,
    map: 'Karte',
    mapView: 'Kartenansicht',
    myCity: 'Mein Ort',
    profile: {
      create: 'Neuen Inhalt erstellen',
      home: 'Profil',
      myContent: 'Meine Inhalte',
      settings: 'Einstellungen'
    },
    routePlanner: 'Routenplaner bbnavi',
    pointsOfInterest: 'Orte und Touren',
    participationProject: {
      home: 'Beteiligung',
      index: 'Beteiligungen'
    },
    search: 'Suche',
    service: 'Service',
    settings: 'Einstellungen',
    sue: {
      mapView: 'Meldungskarte',
      listView: 'Meldungsliste',
      reportView: 'Etwas melden'
    },
    survey: 'Umfrage',
    surveys: 'Umfragen',
    volunteer: {
      calendar: 'Mein Kalender',
      home: 'Ehrenamt',
      me: 'Persönliche Daten',
      groups: 'Meine Gruppen und Vereine',
      groupsFollowing: 'Gruppen und Vereine, denen ich folge',
      groupSearch: 'Suche Inhalte',
      messages: 'Mein Postfach',
      personal: 'Mein Bereich',
      tasks: 'Meine Aufgaben'
    },
    voucher: {
      home: 'TreueClub',
      index: 'Neue Angebote',
      partner: 'Kooperationspartner',
      qr: 'Code scannen'
    },
    wallet: {
      cardAdd: 'Karte hinzufügen',
      cardsList: 'Kartenliste',
      detail: 'Kartendetails',
      home: 'Wallet'
    },
    wasteCollection: 'Abfallkalender',
    weather: 'Wetter'
  },
  search: {
    abort: 'Abbrechen',
    noResults: 'Keine Ergebnisse gefunden.',
    placeholder: 'App durchsuchen',
    pleaseSearch: 'Bitte geben Sie einen Suchbegriff ein.',
    recordTypes: {
      eventRecord: 'Veranstaltungen',
      genericItem: 'Weitere Inhalte',
      newsItem: 'Nachrichten',
      pointOfInterest: 'Orte',
      tour: 'Touren'
    }
  },
  serviceTiles: {
    done: 'Fertig',
    edit: 'Kacheln bearbeiten'
  },
  settingsContents: {
    accessibility: {
      intro:
        'Diese Einstellungen erweitern die systemweiten Bedienungshilfen um app-interne Optionen.',
      reset: 'Auf Standardwerte zurücksetzen',
      setting: 'Barrierefreiheit',
      theme: {
        title: 'Farbschema',
        description: 'Wähle ein helles, dunkles oder vom Gerät gesteuertes Farbschema.',
        light: 'Hell',
        dark: 'Dunkel',
        system: 'Systemeinstellung'
      },
      textSize: {
        title: 'Textgröße',
        description: 'Passe die Schriftgröße in der App stufenweise an.',
        sliderLabel: 'Textgrößenregler',
        decreaseLabel: 'A-',
        increaseLabel: 'A+',
        currentValue: 'Aktuelle Größe: {{value}}',
        levelSmallest: 'Sehr klein',
        levelSmall: 'Klein',
        levelDefault: 'Standard',
        levelLarge: 'Groß',
        levelLarger: 'Sehr groß',
        levelLargest: 'Extra groß',
        levelMaximum: 'Maximum'
      },
      boldText: {
        title: 'Fetter Text',
        description: 'Stellt App-Texte in fetter Schrift dar.'
      },
      isGrayscaleEnabled: {
        title: 'Graustufenmodus',
        description: 'Stellt die App-Inhalte in Graustufen dar.'
      },
      highContrast: {
        title: 'Höherer Kontrast',
        description: 'Reduziert kontrastarme Textfarben für bessere Lesbarkeit.'
      },
      readAloud: {
        title: 'Lesemodus in Details',
        description: 'Ermöglicht das Vorlesen von Detailinhalten per Sprachausgabe.',
        collapsePlayer: 'Lesemodus-Player verkleinern',
        expandPlayer: 'Lesemodus-Player vergrößern',
        pause: 'Vorlesen pausieren',
        progress: 'Abschnitt {{current}} von {{total}}',
        currentTextLabel: 'Aktuell gelesen',
        hideReadAlong: 'Mitlese-Text ausblenden',
        next: 'Nächsten Abschnitt vorlesen',
        resume: 'Vorlesen fortsetzen',
        previous: 'Vorherigen Abschnitt vorlesen',
        showReadAlong: 'Mitlese-Text anzeigen',
        speedFast: '1.2x',
        speedNormal: '1.0x',
        speedSlow: '0.8x',
        speedTitle: 'Vorlesegeschwindigkeit',
        start: 'Vorlesen starten',
        stop: 'Vorlesen stoppen'
      },
      reduceMotion: {
        title: 'Bewegung reduzieren',
        description: 'Verringert Bewegungs- und Übergangseffekte in der App.'
      },
      reduceTransparency: {
        title: 'Transparenz reduzieren',
        description: 'Verwendet stärker deckende Oberflächen und Hervorhebungen.'
      },
      switchLabels: {
        title: 'Ein/Aus-Kennzeichnungen',
        description:
          'Zeigt in Schaltern zusätzlich einen Strich für „Ein“ und einen Kreis für „Aus“ an.'
      }
    },
    analytics: {
      no: 'Nein',
      onActivate:
        'Soll Matomo Analytics aktiviert werden? Dies trägt zur Verbesserung der App bei. Matomo Analytics wird nach der Aktivierung mit dem nächsten Neustart der App wirksam.',
      onActivateWithoutRestart:
        'Soll Matomo Analytics aktiviert werden? Dies trägt zur Verbesserung der App bei.',
      onDeactivate:
        'Soll Matomo Analytics deaktiviert werden? Die Deaktivierung von Matomo Analytics wird mit dem nächsten Neustart der App wirksam.',
      yes: 'Ja'
    },
    ar: {
      setting: 'AR-Einstellungen'
    },
    list: {
      setting: 'App-Aussehen'
    },
    locationService: {
      abort: 'Abbrechen',
      alternativePositionHint:
        'Wenn Ortungsdienste deaktiviert sind, wird stattdessen der alternative Standort verwendet.',
      cancel: 'Abbrechen',
      chooseAlternateLocationButton: 'Alternativen Standort wählen',
      next: 'Weiter',
      ok: 'OK',
      onLocationServiceMissing:
        'Um diese Einstellung zu aktivieren muss zunächst die Berechtigung für Ortungsdienste in den Systemeinstellungen erteilt werden.',
      onSystemPermissionMissing:
        'Um diese Einstellung zu aktivieren muss zunächst die Berechtigung für Ortungsdienste in den Systemeinstellungen erteilt werden. Nach der Aktivierung des Standortdienstes musst du die App neu starten.',
      save: 'Speichern',
      setting: 'Standort',
      settings: 'Einstellungen'
    },
    mowasRegion: {
      setting: 'MoWaS-Regionen'
    },
    onboarding: {
      onActivate: 'Beim nächsten Start wird die App-Einführung angezeigt.',
      onDeactivate: 'Die App-Einführung wird beim nächsten Start nicht angezeigt.',
      ok: 'OK'
    },
    permanentFilter: {
      setting: 'Datenquellen'
    },
    personalizedPush: {
      setting: 'Push-Benachrichtigungen',
      sectionTitle: 'Push-Benachrichtigungen für Nachrichtenkategorien',
      eventSectionTitle: 'Erinnerungen für Veranstaltungskategorien'
    },
    termsAndConditions: {
      abort: 'Abbrechen',
      onActivate: '',
      onDeactivate:
        'Beim nächsten Start wird die Einwilligung zu den Datenschutzhinweisen erneut abgefragt. Ohne die Bestätigung unserer Datenschutzhinweise kannst du die App leider nicht nutzen. Wir behandeln deine Daten dabei stets vertraulich und mit höchster Sorgfalt.',
      ok: 'Einverstanden'
    }
  },
  settingsScreen: {
    resetPersistentCaches: 'Persistente Caches zurücksetzen',
    resetPersistentCachesAbort: 'Abbrechen',
    resetPersistentCachesConfirm: 'Zurücksetzen',
    resetPersistentCachesContent: 'Sollen die persistenten Caches zurückgesetzt werden?',
    resetPersistentCachesError: 'Persistente Caches konnten nicht zurückgesetzt werden.',
    intro: ''
  },
  settingsTitles: {
    accessibility: 'Barrierefreiheit',
    analytics: 'Matomo Analytics',
    arListLayouts: {
      alertTitle: 'Hinweis',
      allDeleteAlertMessage: 'Alle Dateien löschen?',
      allDeleteButtonTitle: 'Alle Dateien löschen',
      allDownloadAlertMessage: 'Möchten Sie alle Dateien herunterladen?',
      allDownloadButtonTitle: 'Alle Dateien herunterladen',
      arListTitle: 'Dateien verwalten',
      cancel: 'Abbrechen',
      continue: 'Weiter',
      deleteAlertButtonText: 'Löschen',
      deleteAlertMessage: 'Möchten Sie die Datei löschen?',
      deleteError:
        'Beim Löschen von Objekten ist ein Problem aufgetreten. Bitte versuchen Sie es erneut',
      downloadAlertButtonText: 'Herunterladen',
      freeMemoryPlace: 'Verfügbarer Speicherplatz auf dem Gerät: ',
      hide: 'Ausblenden',
      ok: 'OK'
    },
    listLayouts: {
      cardList: 'Liste mit großen Bildern',
      cardTextList: 'Textliste beginnend mit großem Bild',
      eventRecordsTitle: 'Veranstaltungen',
      imageTextList: 'Liste mit kleinen Bildern',
      newsItemsTitle: 'Nachrichten',
      pointsOfInterestAndToursTitle: 'Orte und Touren',
      sectionTitle: 'Listen-Layouts',
      textList: 'Textliste'
    },
    locationService: 'Ortungsdienste',
    onboarding: 'App-Einführung',
    pushNotifications: 'Push-Benachrichtigungen',
    termsAndConditions: 'Einwilligung zu Datenschutzhinweisen'
  },
  sue: {
    answer: 'Antworten',
    currentStatus: 'Aktueller Status',
    datetime: 'Datum und Uhrzeit der Meldung',
    description: 'Beschreibung',
    empty: {
      list: 'Schade, es wurden keine passenden Einträge gefunden.'
    },
    filter: {
      allCategories: 'Alle Kategorien',
      allSortingTypes: 'Alle Sortierarten',
      createdBy: 'Erstellt von',
      createdUntil: 'Erstellt bis',
      search: 'Was suchen Sie?',
      selectCategory: 'Kategorie auswählen',
      sortBy: 'Sortieren nach',
      status: 'Status'
    },
    location: 'Ort',
    myReports: 'Meine Meldungen',
    report: {
      addImage: 'Bilder hinzufügen',
      alerts: {
        address: 'Bitte stellen Sie sicher, dass Sie Ihre Adressdaten korrekt eingeben',
        close: 'Schließen',
        contact: 'Bitte geben Sie mindestens eine Kontaktinformation ein',
        city: 'Bitte geben Sie den Ort an',
        dataDeleteAlert: {
          cancel: 'Nein',
          deleteButton: 'Löschen',
          message: 'Sind Sie sicher, dass Sie Ihre eingegebenen Meldungsdaten löschen möchten?',
          ok: 'Ja',
          title: 'Eingabe löschen'
        },
        hint: 'Hinweis',
        imageType: 'Der verwendete Dateityp wird nicht unterstützt.',
        imageGreater30MBError: 'Das ausgewählte Bild darf maximal 30 MB groß sein.',
        imageLocation: 'Die Adressinformationen wurden dem Bild entnommen und vorausgefüllt.',
        imagesTotalSizeError: (size) =>
          `Die ausgewählten Bilder dürfen insgesamt nicht größer als ${size} sein.`,
        imageSelectAlert: {
          camera: 'Bild aufnehmen',
          cancel: 'Abbrechen',
          description:
            'Möchten Sie ein Bild mit der Kamera aufnehmen oder aus der Mediathek auswählen?',
          gallery: 'Mediathek öffnen',
          title: 'Bildquelle auswählen'
        },
        invalidMail: 'Die eingegebene E-Mail-Adresse ist nicht gültig.',
        invalidPhone: 'Die eingegebene Telefonnummer ist nicht gültig.',
        limitOfArea: (city) => `Bitte geben Sie nur Standorte für ${city} ein.`,
        location: 'Bitte wählen Sie einen Ort auf der Karte aus.',
        missingAnyInput: 'Bitte füllen Sie alle Pflichtfelder aus',
        no: 'Nein',
        myLocation: 'Möchten Sie Ihren aktuellen Standort als Adresse übernehmen?',
        ok: 'OK',
        serviceCode: 'Bitte wählen Sie aus, um welches Thema es in dem Bericht geht.',
        settings: 'Einstellungen',
        street: 'Bitte geben Sie die Straße an',
        terms: 'Bitte akzeptieren Sie die Datenschutzbestimmung und Nutzungsbedingung.',
        title: 'Bitte kurz beschreiben, worum es geht.',
        yes: 'Ja',
        postalCode: 'Bitte geben Sie die Postleitzahl an',
        postalCodeLength: 'Postleitzahl muss 5-stellig sein.'
      },
      back: 'Zurück',
      city: 'Ort',
      description: 'Ausführliche Beschreibung',
      descriptionPlaceholder: 'Weitere Hinweise',
      email: 'E-Mail-Adresse',
      emailHint:
        'ⓘ Bedenken Sie: Ohne Angabe einer E-Mail-Adresse können wir Ihnen leider keine Rückmeldung geben.',
      errorText: 'muss ausgefüllt werden',
      firstName: 'Vorname',
      houseNumber: 'Hausnummer',
      imageHint: (maxFileCount) => `ⓘ Es können bis zu ${maxFileCount} Fotos hochgeladen werden`,
      lastName: 'Nachname',
      mapHint:
        'ⓘ Sie können einen Standort auf der Karte wählen oder Ihren aktuellen Standort verwenden.',
      next: 'Weiter',
      phone: 'Telefonnummer',
      sendReport: 'Meldung senden',
      sendReportDone: {
        feedbackHeader: 'Gib uns dein Feedback',
        messagePlaceholder: 'Deine Verbesserungsidee',
        messageTitle: 'Hast du noch eine Verbesserungsidee?',
        ratingTitle: 'Wie zufrieden bist du mit der App?',
        sendButton: 'Absenden',
        toEntryList: 'Zur Meldungsliste'
      },
      street: 'Straße',
      termsInputCheckbox: 'Ich stimme den folgenden Bedingungen zu:',
      termsOfService: 'Datenschutzbestimmung',
      termsOfUse: 'Nutzungsbedingungen',
      title: 'Kurze Beschreibung',
      titlePlaceholder: 'Hier eingeben',
      postalCode: 'Postleitzahl'
    },
    reports: 'Meldungen',
    result: 'Ergebnis',
    results: 'Ergebnisse',
    showListView: 'Liste',
    showMapView: 'Karte öffnen',
    viewMyReportDetail: 'Meinen gespeicherten Bericht anzeigen',
    viewMyReports: 'Meine Meldungen ansehen',
    viewOfficialReportDetail: 'Behördliche Meldungsdetails ansehen',
    viewReports: 'Meldungen ansehen'
  },
  survey: {
    archive: 'Umfrage-Archiv',
    answerLabelPrefix: {
      de: 'Antwort',
      pl: 'Odpowiedź'
    },
    changeAnswer: {
      de: 'Antwort ändern',
      pl: 'Zmień odpowiedź'
    },
    comments: {
      de: 'Kommentare',
      pl: 'Komentarze'
    },
    commentSubmissionAlert: {
      de: 'Ihr Kommentar wird nun redaktionell geprüft und schnellstmöglich veröffentlicht.',
      pl: 'Twój komentarz zostanie teraz zweryfikowany przez redakcję i opublikowany tak szybko, jak to możliwe.'
    },
    commentSubmissionAlertTitle: 'Ihr Kommentar wird nun redaktionell geprüft',
    dateEnd: {
      de: 'Abschluss der Umfrage:',
      pl: 'Zakończenie ankiety:'
    },
    dateStart: {
      de: 'Start der Umfrage:',
      pl: 'Rozpoczęcie ankiety:'
    },
    errors: {
      submissionBody:
        'Beim Abgeben der Stimme ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut.',
      submissionTitle: 'Fehler'
    },
    hint: {
      de: 'Die Umfrageergebnisse werden erst angezeigt, wenn Sie Ihre Stimme abgegeben haben oder die Umfrage beendet wurde.',
      pl: 'Wyniki ankiety nie będą wyświetlane, dopóki nie oddasz głosu lub ankieta nie zostanie zakończona.'
    },
    multiSelectPossible: {
      de: 'Mehrfachantwort möglich.',
      pl: 'Wybór wielokrotnych odpowiedzi jest możliwy.'
    },
    result: {
      de: 'Ergebnis',
      pl: 'Wynik'
    },
    submitAnswer: {
      de: 'Antwort senden',
      pl: 'Wyślij odpowiedź'
    },
    submitComment: {
      de: 'Kommentar senden',
      pl: 'Wyślij komentarz'
    },
    submitSuccess: {
      entry:
        'Mit Ihren Ideen und Rückmeldungen helfen Sie uns dabei, den Service der Gemeinde weiter zu verbessern.',
      header: 'Vielen Dank für die Teilnahme an unserer Umfrage.'
    }
  },
  tabBarLabel: {
    about: 'Menü',
    favorites: 'Favoriten',
    home: 'Start',
    profile: 'Profil',
    company: 'Unternehmen',
    events: 'Events',
    pointsOfInterest: 'POI',
    service: 'Service',
    volunteer: 'Ehrenamt'
  },
  tour: {
    description: 'Beschreibung',
    direction: 'Richtung',
    directions: {
      east: 'Osten',
      north: 'Norden',
      northEast: 'Nordosten',
      northWest: 'Nordwesten',
      south: 'Süden',
      southEast: 'Südosten',
      southWest: 'Südwesten',
      west: 'Westen'
    },
    distance: 'Entfernung',
    end: 'Tourende',
    next: 'Nächster',
    operatingCompany: 'Veranstalter',
    overview: 'Übersicht',
    previous: 'Vorheriger',
    showOnMap: 'Auf Karte anzeigen',
    start: 'Tourbeginn',
    stop: 'Stopp',
    tour: 'Tourverlauf',
    tourStart: 'Tour starten',
    tourStop: 'Tourstopp'
  },
  updateAlert: {
    later: 'Später',
    updateMessage: 'Eine neue Version der App ist verfügbar. Möchtest du jetzt aktualisieren?',
    updateNow: 'Jetzt aktualisieren',
    updateRequiredMessage:
      'Hey! Wir haben eine neue Version der App veröffentlicht. Aktualisiere jetzt, um von den neuesten Verbesserungen zu profitieren.',
    updateRequiredTitle: 'Aktualisierung erforderlich',
    updateTitle: 'Neue Version verfügbar'
  },
  otaUpdateAlert: {
    updateMessage: 'Auf "Jetzt aktualisieren" tippen, um die neueste Version direkt zu verwenden.',
    updateNow: 'Jetzt aktualisieren',
    updateTitle: 'Neue Version verfügbar'
  },
  volunteer: {
    abort: 'Abbrechen',
    about: 'Über',
    aboutMe: 'Über mich',
    accept: 'Akzeptieren',
    accessionDirective: 'Beitritts-Richtlinie',
    addDocument: 'Dokument hinzufügen',
    addImage: 'Bild hinzufügen',
    admin: 'Administrator',
    applicants: 'Beitrittsanfragen',
    attend: 'Interessiert',
    attendInfo:
      'Wenn Sie Interesse an dieser Veranstaltung bekunden wird diese in den Kalender in Ihrem Bereich übernommen.\n',
    birthday: 'Geburtstag',
    calendarMy: 'Mein Kalender',
    calendarNew: 'Termin erstellen',
    calendarExport: 'In Kalender exportieren',
    city: 'Ort',
    commentAnswerNew: 'Antworten',
    commentDelete: 'Kommentar löschen',
    commentDeleteConfirm: 'Möchten Sie diesen Kommentar wirklich löschen?',
    commentEdit: 'Kommentar bearbeiten',
    commentLabel: 'Kommentar',
    commentNew: 'Kommentieren',
    contactGroupOwner: 'Gruppenbesitzer kontaktieren',
    conversationAllStart: 'Unterhaltung mit allen beginnen',
    conversations: 'Mein Postfach',
    conversationStart: 'Unterhaltung beginnen',
    country: 'Land',
    delete: 'Löschen',
    description: 'Beschreibung',
    documentGreater10MBError: 'Das ausgewählte Dokument darf maximal 10 MB groß sein.',
    documents: 'Dokumente',
    edit: 'Daten bearbeiten',
    email: 'E-Mail',
    emailError: 'E-Mail muss korrekt ausgefüllt werden',
    emailInvalid: 'E-Mail ungültig',
    endDate: 'Enddatum',
    endTime: 'Endzeit',
    enterCode: 'Code eingeben',
    enterCodeInfo:
      'Bitte klicken Sie hier, wenn Sie bereits einen Bestätigungs-Code von uns erhalten haben:\n',
    enterCodeSentInfo:
      'Wir haben gerade einen Bestätigungs-Code an die von Ihnen angegebene E-Mail-Adresse versandt. Bitte geben Sie diesen Code in das entsprechende Feld ein.',
    entranceFee: 'Eintrittspreis',
    errorLoadingUser: 'Beim Laden deiner Daten ist ein Fehler aufgetreten. Bitte erneut einloggen.',
    errorLoadingUserNotificationSettings:
      'Beim Laden deiner Einstellungen ist ein Fehler aufgetreten. Bitte erneut versuchen.',
    eventRecord: {
      appointments: 'Termine'
    },
    events: 'Veranstaltungen',
    facebook: 'Facebook',
    fax: 'Fax',
    filter: {
      allSortingTypes: 'Alle Sortierarten',
      chooseSort: 'Sortierung wählen',
      chooseStatus: 'Status wählen',
      dateFrom: 'Von',
      dateTo: 'Bis',
      sort: 'Sortierung',
      sortBy: 'Sortieren nach',
      status: 'Status',
      statuses: {
        archived: 'Archiviert',
        follow: 'Folgend',
        member: 'Mitglied',
        none: 'Weder..noch'
      }
    },
    firstname: 'Vorname',
    firstnameError: 'Vorname muss ausgefüllt werden',
    flickr: 'flickr',
    gender: 'Geschlecht',
    group: 'Gruppe/Verein',
    groupFirstname: '(Vereins)Name',
    groupFirstnameError: '(Vereins)Name muss ausgefüllt werden',
    groupNew: 'Gruppe/Verein erstellen',
    groupPlaceholder: 'Bitte wählen Sie',
    groupRegister: 'Ich registriere mich als',
    groupSearch: 'Suche Inhalte',
    groupSearchNew: 'Stichwörter',
    groups: 'Gruppen und Vereine',
    groupsMy: 'Meine Gruppen und Vereine',
    groupsSearchPlaceholder: 'z.B. Sportverein',
    imageGreater10MBError: 'Das ausgewählte Bild darf maximal 10 MB groß sein.',
    images: 'Aussagekäftiges Bild',
    invalidMail: '-Addresse ist keine gültige E-Mail-Adresse.',
    invalidUrl: '-URL ist keine gültige URL',
    invite: 'Jemanden einladen',
    join: {
      1: 'Beitrittsanfrage stellen',
      2: 'Beitreten'
    },
    lastname: 'Nachname',
    lastnameError: 'Nachname muss ausgefüllt werden',
    leave: 'Verlassen',
    likeDelete: 'Gefällt mir nicht mehr',
    likeNew: 'Gefällt mir',
    linkedin: 'Linkedin',
    location: 'Ort',
    login: 'Anmelden',
    loginFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    loginFailedTitle: 'Fehler bei der Anmeldung',
    loginTitle: 'Anmelden',
    mediaGreater10MBError: 'Das ausgewählte Medien darf maximal 10 MB groß sein.',
    member: 'Mitglied',
    members: 'Mitglieder',
    memberships: 'Mitgliedschaften',
    message: 'Nachricht',
    messageNew: 'Nachricht senden',
    moderator: 'Moderator',
    myProfile: 'Mein Profil',
    mySpace: 'MySpace',
    name: 'Name',
    next: 'Weiter',
    noGroups: 'Dir gehören keine Gruppen oder Vereine, in denen du Termine eintragen könntest.',
    notAttend: 'Nicht mehr interessiert',
    notificationsTitle: 'Benachrichtigungen',
    noUsers: 'Es gibt keine Personen, denen du schreiben könntest.',
    ok: 'OK',
    organizer: 'Veranstalter',
    owner: 'Inhaber',
    participantInfo: 'Informationen für Interessierte',
    participants: 'Interessierte',
    password: 'Passwort',
    passwordConfirmation: 'Passwort bestätigen',
    passwordDoNotMatch: 'Passwörter stimmen nicht überein',
    passwordError: 'Passwort muss ausgefüllt werden',
    passwordForgotten: 'Passwort vergessen',
    passwordLengthError: 'Das Passwort sollte mindestens 5 Zeichen lang sein',
    pending: 'Beitrittsanfrage ausstehend',
    phoneMobile: 'Mobile Nummer',
    phonePrivate: 'Privat Nummer',
    phoneWork: 'Arbeit Nummer',
    postalCode: 'Postleitzahl',
    postDelete: 'Beitrag löschen',
    postDeleteConfirm:
      'Möchten Sie diesen Beitrag wirklich löschen? Dieser Vorgang kann nicht rückgängig gemacht werden.',
    postEdit: 'Beitrag bearbeiten',
    postLabel: 'Beitragstext',
    postNew: 'Beitrag erstellen',
    posts: 'Beiträge',
    postsIndexLink: 'Alle Beiträge anzeigen',
    privacyChecked: 'Mit der Registrierung akzeptieren Sie die ',
    privacyCheckLink: 'Datenschutzbestimmungen',
    privacyCheckRequireBody: 'Bitte bestätigen Sie die Datenschutzbestimmungen.',
    privacyCheckRequireTitle: 'Hinweis',
    publish: 'Veröffentlichen',
    recipient: 'Empfänger',
    register: 'Registrieren',
    registrationAllFieldsRequiredBody:
      'Damit die Registrierung abgesendet werden kann, muss das Formular vollständig ausgefüllt sein.',
    registrationAllFieldsRequiredTitle: 'Hinweis',
    registrationFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    registrationFailedTitle: 'Fehler bei der Registrierung',
    registrationPrivacyLink: 'Datenschutzerklärung.',
    registrationPrivacyText:
      'Ich bin damit einverstanden, dass meine Angaben gespeichert werden. Weitere Informationen unter:',
    registrationTitle: 'Registrieren',
    reject: 'Ablehnen',
    requestPending:
      'Ihre Beitrittsanfrage wird schnellstmöglich vom Gruppenadministrator bearbeitet',
    report: {
      action: (target) => `${target} melden`,
      actionHint: 'Öffnet die Auswahl für den Meldegrund',
      cancelHint: 'Schließt den Dialog, ohne eine Meldung zu senden',
      duplicateMessage: 'Ihre bestehende Meldung wurde mit dem ausgewählten Grund aktualisiert.',
      errors: {
        authentication: 'Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.',
        forbidden: 'Dieses Ziel kann von Ihnen nicht gemeldet werden.',
        generic: 'Die Meldung konnte nicht gesendet werden. Bitte versuchen Sie es erneut.',
        invalid: 'Der gewählte Meldegrund ist für dieses Ziel nicht gültig.',
        network: 'Keine Verbindung zum Server. Bitte prüfen Sie Ihre Internetverbindung.',
        notFound: 'Der Inhalt ist nicht mehr verfügbar.',
        unavailable:
          'Die Meldefunktion ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.'
      },
      label: 'Melden',
      reasonLabel: 'Grund:',
      reasons: {
        misleading: 'Irreführend',
        offensive: 'Anstößig',
        spam: 'Spam',
        wrongSpace: 'Falscher Space'
      },
      sending: 'Wird gesendet…',
      submit: 'Meldung senden',
      submitHint: 'Sendet die Meldung mit dem ausgewählten Grund',
      successMessage: 'Vielen Dank. Ihre Meldung wurde gesendet.',
      successTitle: 'Meldung erfolgreich',
      targets: {
        comment: 'Kommentar',
        event: 'Veranstaltung',
        group: 'Gruppe',
        post: 'Beitrag',
        profile: 'Profil'
      },
      title: 'Inhalt melden'
    },
    save: 'Speichern',
    search: 'Suche',
    send: 'Senden',
    showPreviousComments: (commentsCount) => `Zeige die vorherigen ${commentsCount} Kommentare`,
    signupFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    signupFailedTitle: 'Fehler bei der Registrierung',
    skype: 'Skype',
    startDate: 'Startdatum',
    startTime: 'Startzeit',
    state: 'Bundesland/Kanton',
    street: 'Straße',
    subject: 'Betreff',
    tags: 'Themen',
    title: 'Titel',
    token: 'Code',
    tokenError: 'Code muss ausgefüllt werden',
    topics: 'Themen',
    twitter: 'Twitter',
    username: 'Benutzername',
    usernameError: 'Benutzername muss ausgefüllt werden',
    usernameErrorLengthError: 'Der Benutzername sollte mindestens 4 Zeichen lang sein',
    usernameOrEmail: 'Benutzername oder E-Mail',
    vimeo: 'Vimeo',
    visibility: 'Sichtbarkeit',
    website: 'Home page',
    xing: 'xing',
    xmpp: 'xmpp',
    youtube: 'Youtube'
  },
  voucher: {
    abort: 'Abbrechen',
    detailScreen: {
      available: 'Verfügbar',
      availableFrom: 'Verfügbar ab',
      availableTo: 'Verfügbar bis',
      cancel: 'Abbrechen',
      checkboxLabel: 'Ja, ich habe die Konditionen verstanden.',
      close: 'Schließen',
      daily: 'pro Tag',
      desiredQuantity: 'Gewünschte Anzahl',
      discountAmount: (amount) => `${amount} Rabatt`,
      discountPercentage: (percentage) => `${percentage} % Rabatt`,
      emptyMessage: 'Der Inhalt kann nicht geladen werden. Bitte versuchen Sie es später erneut.',
      frequency: (maxPerPerson, frequency) =>
        `${maxPerPerson || 1}x pro Person ${texts.voucher.detailScreen[frequency]} einlösbar`,
      isNotAvailable: 'Gutschein derzeit nicht verfügbar',
      limit: (availableQuantity, maxQuantity) =>
        `Limitiert: ${availableQuantity}/${maxQuantity} verfügbar`,
      monthly: 'pro Monat',
      once: 'einmalig',
      progressSubtitle: 'Minuten',
      progressTitle: 'Der Coupon läuft ab in',
      quarterly: 'pro Quartal',
      redeem: 'Gutschein einlösen',
      redeemDescription: 'Bitte zeigen Sie den Coupon beim Bezahlen vor.',
      redeemed: 'Gutschein eingelöst',
      redeemErrorDescription: 'Dieser Coupon ist nur einmal einlösbar',
      redeemErrorTitle: 'Fehler beim Einlösen',
      redeemNow: 'Jetzt einlösen',
      redeemTitle: 'Sie können den Gutschein nun verwenden',
      sheetDescription:
        'Sie haben nach Bestätigung 15 Minuten Zeit den automatisch erzeugten Coupon beim Bezahlen vorzuzeigen. Nach 15 Minuten läuft der Coupon ab. Sie brauchen keinen Internetempfang um einen Coupon zu erstellen.',
      sheetTitle: 'Möchten Sie den Gutschein einlösen?',
      toPartnerButton: 'Zum Kooperationspartner',
      weekly: 'pro Woche',
      yearly: 'pro Jahr'
    },
    indexLoginDescription:
      'Um die Angebote einlösen zu können, melden Sie sich bitte mit Ihrem Strom- oder Gas-Vertragskonto an.',
    indexLoginTitle: 'Bitte einloggen',
    key: 'Nachname Vertragspartner',
    login: 'Anmelden',
    loginButton: 'Zum Login',
    loginFailedBody: 'Bitte Eingaben überprüfen und erneut versuchen.',
    loginFailedTitle: 'Fehler bei der Anmeldung',
    loginTitle: 'Anmelden',
    offersCategories: 'Angebote Kategorien',
    result: 'Ergebnis',
    results: 'Ergebnisse',
    scannerScreen: {
      cameraPermissionMissing:
        'Zum Scannen eines QR-Codes wird die Berechtigung benötigt, die Kamera zu nutzen.',
      cameraPermissionMissingBody:
        'Bitte überprüfen Sie Ihre Berechtigungseinstellungen im System.',
      cameraPermissionMissingButton: 'Zur Berechtigung',
      cancel: 'Abbrechen',
      errorBody: 'Beim Scannen des Codes ist ein Fehler aufgetreten. Bitte erneut versuchen.',
      errorButton: 'Erneut versuchen',
      errorTitle: 'Fehler',
      requestPermissionButton: 'Berechtigung anfordern',
      scannerTitle: 'QR-Code scannen'
    },
    secret: 'Vertragskonto-Nr.'
  },
  wallet: {
    add: {
      button: 'Karte hinzufügen',
      cardAddDescription: 'Geben Sie Ihre Kartendaten ein und speichern Sie sie.',
      cardAddTitle: 'Karte hinzufügen',
      cardScan: 'Karte scannen',
      noCardsAvailable: 'Keine Kartentypen verfügbar',
      selectCardType: 'Kartentyp auswählen',
      inputs: {
        cardNameInputPlaceholder: 'Kartenname eingeben',
        cardNameInputTitle: 'Kartenname',
        cardNumberHint: 'Bitte Nummer eingeben oder per Kamera scannen.',
        cardNumberInputPlaceholder: 'Kartennummer eingeben',
        cardNumberInputTitle: 'Kartennummer',
        cardPinInputPlaceholder: 'PIN eingeben',
        cardPinInputTitle: 'PIN',
        errors: {
          cardNumberRequired: (cardType) => `${cardType} muss ausgefüllt werden`,
          cardPinRequired: (cardType) => `${cardType} muss ausgefüllt werden`,
          lengthExceeded: (cardType, maxLength) => `${cardType} muss ${maxLength}-stellig sein`
        }
      }
    },
    alert: {
      duplicateCardMessage: 'Diese Karte wurde bereits hinzugefügt.',
      duplicateCardTitle: 'Karte existiert bereits',
      invalidCardMessage:
        'Die eingegebenen Kartendaten sind ungültig. Bitte überprüfen und erneut versuchen.',
      invalidCardTitle: 'Ungültige Karte'
    },
    detail: {
      balance: 'Guthaben',
      bonusNumber: 'Bonuskartennummer',
      cancel: 'Abbrechen',
      close: 'Schließen',
      code: 'Code',
      couponNumber: 'Gutschein-Nummer',
      deleteAnywayButton: 'Trotzdem löschen',
      deleteButton: 'Löschen',
      deleteConfirmationMessage: (value) =>
        `Es ist noch ein Restguthaben von ${value} € vorhanden.`,
      deleteConfirmationTitle: 'Karte wirklich löschen?',
      deleteErrorMessage:
        'Beim Löschen der Karte ist ein Fehler aufgetreten. Bitte erneut versuchen.',
      deleteSuccessMessage: 'Die Karte wurde erfolgreich gelöscht.',
      errorTitle: 'Fehler',
      expandCode: 'Code vergrößern',
      lastTransactions: 'Ihre letzten 10 Buchungen',
      noCardsAvailable: 'Keine Kartendaten verfügbar.',
      pin: 'PIN',
      share: 'Teilen',
      shareErrorMessage:
        'Beim Teilen der Kartendaten ist ein Fehler aufgetreten. Bitte erneut versuchen.',
      togglePinShow: 'PIN anzeigen',
      togglePinHide: 'PIN verbergen',
      updateBalance: 'Guthaben aktualisieren'
    },
    home: {
      buttonText: 'Karte Hinzufügen',
      description: 'Füge deine erste Karte hinzu und habe alle wichtigen Dokumente immer dabei',
      infoText:
        '<h2 style="color: #008000;">Wichtiger Hinweis zum Datenschutz</h2><p>Deine Karten werden sicher auf dem lokalen Gerät gespeichert. Es findet keine Übertragung an den Appbetreiber statt.</p><p><strong>Achtung: Wenn du die App löschst, werden auch deine Kartenunwiderruflich entfernt.</strong></p>',
      title: 'Deine digitalen Karten'
    }
  },
  wasteCalendar: {
    disruptionNotificationsHeading: 'Störungshinweise',
    selectWasteLocationForDisruptionsHint: 'Bitte wählen Sie zuerst einen Abholort aus.',
    calendarIntro:
      'Klicken Sie auf die Farbpunkte um die genauen Informationen zu den Abfallterminen ablesen zu können.',
    chooseCategory: 'Kategorien auswählen',
    configureReminder: 'Erinnerungen einstellen',
    daysBefore: 'Tag(e) vor Abholung',
    errorOnUpdateBody: 'Beim Aktualisieren Ihrer Einstellungen ist ein Fehler aufgetreten.',
    errorOnUpdateTitle: 'Fehler',
    exportAlertBody:
      'Ein Download wird in einem externen Browser gestartet.\nNachdem der Download abgeschlossen ist, können Sie die Termine durch Öffnen der Datei in Ihren Kalender importieren.',
    exportAlertTitle: 'Abfallkalender',
    exportButton: 'Kalender exportieren',
    exportCalendar: 'Kalender exportieren',
    hintCityAndStreet: 'Bitte geben Sie Ihre Ortschaft und anschließend Ihre Straße an.',
    hintStreet: 'Bitte geben Sie Ihre Straße an.',
    selectStreetSuggestion: 'Bitte wählen Sie eine Straße aus den Vorschlägen aus.',
    noMatchingStreets: 'Keine Straße gefunden. Prüfen Sie die Schreibweise.',
    streetSearchError: 'Die Straßen konnten nicht geladen werden. Prüfen Sie Ihre Verbindung.',
    location: 'Ortschaft',
    localReminderCoverageNotificationBody:
      'Bitte öffne die App, um Abfalltermine und Erinnerungen zu synchronisieren.',
    localReminderCoverageNotificationTitle: 'Abfallkalender aktualisieren',
    localReminderNotificationTitle: 'Abfallkalender',
    myLocation: 'Meine Straße',
    notifications: 'Benachrichtigungen',
    notificationsDisabledHint:
      'Die Push-Benachrichtigungen sind in den App-Einstellungen deaktiviert. Daher werden auch keine Push-Benachrichtigungen für die Abfallarten gesendet.',
    notificationsOn: 'Benachrichtigungen an',
    notificationSettingsLink: 'Zu den App-Einstellungen',
    wasteReminderFailedAction: 'Erneut versuchen',
    wasteReminderFailedBody:
      'Deine Einstellungen bleiben gespeichert. Wir versuchen es beim nächsten App-Start erneut.',
    wasteReminderFailedTitle: 'Abfall-Erinnerungen konnten nicht geplant werden',
    wasteReminderPermissionAction: 'Systemeinstellungen öffnen',
    wasteReminderPermissionBody:
      'Bitte erlaube Benachrichtigungen in den Systemeinstellungen, damit deine Abfall-Erinnerungen geplant werden können.',
    wasteReminderPermissionTitle: 'Abfall-Erinnerungen sind nicht erlaubt',
    onDayBeforeCollection: 'Am Vortag',
    onDayOfCollection: 'Am Tag der Abholung',
    oneDayBefore: '1 Tag vorher',
    xDaysBefore: 'Tage vorher',
    reminder: 'Erinnerung',
    reminders: 'Erinnerungen',
    scheduledWasteReminderCount: (count) =>
      count === 1
        ? 'Aktuell ist 1 Erinnerung lokal auf diesem Gerät vorausgeplant.'
        : `Aktuell sind ${count} Erinnerungen lokal auf diesem Gerät vorausgeplant.`,
    reminderTime: 'Zu welcher Uhrzeit möchten Sie benachrichtigt werden?',
    sameDay: 'selber Tag',
    save: 'Änderungen speichern',
    street: 'Straße',
    timeOfDay: 'Uhrzeit',
    unableToLoad:
      'Beim Laden Ihrer Einstellungen ist ein Fehler aufgetreten. Bitte überprüfen Sie Ihre Verbindung und versuchen Sie es erneut.',
    updateReminderSettings: 'Änderungen speichern',
    updateSuccess: 'Die Einstellungen wurden erfolgreich gespeichert.',
    whichDay: 'Möchten Sie am Vortag oder am Tag der Abholung benachrichtigt werden?',
    whichType: 'Für welche Müllsorten möchten Sie Erinnerungen?'
  },
  waterTemperature: {
    headerTitle: 'Wassertemperatur'
  },
  weather: {
    alertsHeadline: 'Warnungen',
    alertsText: (from, to) => `Zwischen ${from} Uhr und ${to} Uhr.`,
    currentHeadline: 'Vorschau',
    nextDaysHeadline: 'Wetter der nächsten Tage',
    noData:
      'Beim Abrufen der Daten ist ein Fehler aufgetreten. Bitte versuchen Sie es später erneut.',
    now: 'Jetzt',
    today: 'Heute',
    tomorrow: 'Morgen'
  },
  whistleblow: {
    abort: 'Abbrechen',
    inputCode: 'Zugangscode',
    inputDescription: 'Inhalt',
    inputErrorText: 'muss ausgefüllt werden',
    inputFile: 'Anhang',
    inputMail: 'E-Mail',
    inputTitle: 'Betreff',
    invalidMail: '-Adresse ist nicht gültig.',
    send: 'Hinweis senden',
    sendCode: 'Bericht anzeigen'
  },
  widgets: {
    constructionSites: 'Baustellen',
    custom: 'Benutzerdefiniert',
    events: 'Events',
    lunch: 'Gastro',
    surveys: 'Umfragen',
    vouchers: 'Angebote',
    water: 'Wasser',
    weather: 'Wetter'
  }
};
