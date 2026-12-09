import { ReqoreButton, ReqoreControlGroup, ReqoreVerticalSpacer } from '@qoretechnologies/reqore';
import { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import { isEqual } from 'lodash';

/**
 * A value a field message offers in place of the one the field holds: "Use orders-1" under "Another rule already
 * uses this name". A descriptor, not a callback, so a schema served as JSON can carry it; the form puts the value in
 * the field itself, the same way typing it would.
 */
export interface IFieldMessageOffer {
  /** What the field takes when the offer is used. */
  value: unknown;
  /** The button's words: what using it does ("Use orders-1"). */
  label: string;
  icon?: IReqoreIconName;
}

export interface IFieldMessageOffersProps {
  offers?: IFieldMessageOffer[];
  /** The field's value now. An offer of the value it already holds has nothing to do, and is not shown. */
  current?: unknown;
  onOffer: (value: unknown) => void;
}

/**
 * A field message's offers as buttons under its words, at every width.
 *
 * They are the message's answer to what it says, so they stay with it: never in the row's menu, where an action
 * injected beside the field goes on a phone, and never a hover away. A read-only form shows the message without them.
 */
export const FieldMessageOffers = ({ offers, current, onOffer }: IFieldMessageOffersProps) => {
  const shown = (offers || []).filter((offer) => !isEqual(offer.value, current));

  if (!shown.length) {
    return null;
  }

  return (
    <>
      <ReqoreVerticalSpacer height={6} />
      <ReqoreControlGroup wrap className='options-message-offers'>
        {shown.map((offer, index) => (
          <ReqoreButton
            key={`${offer.label}-${index}`}
            size='small'
            fixed
            icon={offer.icon}
            className='options-message-offer'
            onClick={(event?: React.MouseEvent) => {
              // a message sits inside a row whose own click opens or closes it
              event?.stopPropagation?.();
              onOffer(offer.value);
            }}
          >
            {offer.label}
          </ReqoreButton>
        ))}
      </ReqoreControlGroup>
    </>
  );
};
