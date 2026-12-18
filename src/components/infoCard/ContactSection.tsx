import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Divider, Icon as RNEIcon } from 'react-native-elements';

import { consts, Icon, texts } from '../../config';
import { openLink } from '../../helpers';
import { Contact } from '../../types';
import { RegularText } from '../Text';
import { DetailRow } from '../detail/DetailRow';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { useTheme } from '../../hooks/useTheme';

const ContactView = ({ contact }: { contact?: Contact }) => {
  const { colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const a11yText = consts.a11yLabel;

  if (!contact) {
    return null;
  }

  return (
    <>
      {(!!contact.lastName || !!contact.firstName) && (
        <>
          <DetailRow
            renderIcon={(size) => (
              <RNEIcon name="person" type="material" color={colors.primary} size={size} />
            )}
          >
            <RegularText>
              {[contact.firstName, contact.lastName].filter(Boolean).join(' ')}
            </RegularText>
          </DetailRow>
          <Divider style={styles.divider} />
        </>
      )}

      {!!contact.phone && (
        <>
          <TouchableOpacity
            accessibilityLabel={texts.accessibilityLabels.actions.call}
            onPress={() => openLink(`tel:${contact.phone}`)}
          >
            <DetailRow renderIcon={(size) => <Icon.Phone size={size} />}>
              <RegularText
                primary
                accessibilityLabel={`${consts.a11yLabel.phoneNumber} (${contact.phone})
            ${consts.a11yLabel.button} ${consts.a11yLabel.phoneAppHint}`}
              >
                {contact.phone}
              </RegularText>
            </DetailRow>
          </TouchableOpacity>

          <Divider style={styles.divider} />
        </>
      )}

      {!!contact.email && (
        <>
          <TouchableOpacity
            accessibilityLabel={texts.accessibilityLabels.actions.sendEmail}
            onPress={() => openLink(`mailto:${contact.email}`)}
          >
            <DetailRow renderIcon={(size) => <Icon.Mail size={size} />}>
              <RegularText
                primary
                accessibilityLabel={`
                ${a11yText.mail} (${contact.email}) ${a11yText.button} ${a11yText.mailHint}
              `}
              >
                {contact.email}
              </RegularText>
            </DetailRow>
          </TouchableOpacity>

          <Divider style={styles.divider} />
        </>
      )}

      {!!contact.fax && (
        <>
          <DetailRow
            renderIcon={(size) => (
              <RNEIcon name="print" type="material" color={colors.primary} size={size} />
            )}
          >
            <RegularText primary accessibilityLabel={`${a11yText.fax} (${contact.fax})`}>
              {contact.fax}
            </RegularText>
          </DetailRow>

          <Divider style={styles.divider} />
        </>
      )}
    </>
  );
};

export const ContactSection = ({
  contact,
  contacts
}: {
  contact?: Contact;
  contacts?: Contact[];
}) => {
  const mergedContacts = [contact, ...(contacts ?? [])];

  return (
    <>
      {mergedContacts.map((contact, index) => (
        <ContactView contact={contact} key={index} />
      ))}
    </>
  );
};

const createStyles = (colors) => ({
  divider: {
    backgroundColor: colors.placeholder
  }
});
