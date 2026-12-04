import React, { useEffect, useRef, useState } from 'react';
import { connect } from 'react-redux';
import dayjs from 'dayjs';

import { Grid, Typography } from '@material-ui/core';

import { pushTimelineRange } from '../../actions';
import { fetchEvents, fetchLocations } from '../../actions/cached';
import Colors from '../../colors';
import { useWindowWidth } from '../../hooks/window';
import { RightArrow } from '../../icons';
import { formatDriveDuration, filterRegularClick } from '../../utils';
import { isMetric, KM_PER_MI } from '../../utils/conversions';
import Timeline from '../Timeline';

const DriveListItem = (props) => {
  const el = useRef();
  const [isVisible, setVisible] = useState(false);
  const windowWidth = useWindowWidth();
  const { dispatch, drive } = props;

  useEffect(() => {
    const onScroll = () => {
      if (!isVisible && el.current && window && (!window.visualViewport
          || window.visualViewport.height >= el.current.getBoundingClientRect().y - 300)
      ) {
        setVisible(true);
        dispatch(fetchEvents(drive));
        dispatch(fetchLocations(drive));

        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
      }
    };

    window.addEventListener('scroll', onScroll);
    window.addEventListener('resize', onScroll);
    onScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [drive, dispatch, isVisible, el]);

  const onClick = filterRegularClick(
    () => dispatch(pushTimelineRange(drive.log_id, 0, drive.duration, true)),
  );

  const small = windowWidth < 580;
  const dateFormat = small ? 'ddd, MMM D' : 'dddd, MMM D';
  const startDateObj = dayjs(drive.start_time_utc_millis);
  const startTime = startDateObj.format('HH:mm');
  const startDate = startDateObj.format(dayjs().year() === startDateObj.year() ? dateFormat : `${dateFormat}, YYYY`);
  const endTime = dayjs(drive.end_time_utc_millis).format('HH:mm');
  const duration = formatDriveDuration(drive.duration);

  const distance = isMetric()
    ? `${+(drive.distance * KM_PER_MI).toFixed(1)} km`
    : `${+drive.distance.toFixed(1)} mi`;

  /* eslint-disable key-spacing, no-multi-spaces */
  const gridStyle = small ? {
    date:   { order: 1, maxWidth: '72%', flexBasis: '72%', marginBottom: 12 },
    dur:    { order: 2, maxWidth: '28%', flexBasis: '28%', marginBottom: 12 },
    origin: { order: 3, maxWidth: '50%', flexBasis: '50%' },
    dest:   { order: 4, maxWidth: '50%', flexBasis: '50%' },
  } : {
    date:   { order: 1, maxWidth: '28%', flexBasis: '26%' },
    dur:    { order: 2, maxWidth: '14%', flexBasis: '14%' },
    origin: { order: 3, maxWidth: '26%', flexBasis: '22%' },
    dest:   { order: 4, maxWidth: '26%', flexBasis: '22%' },
    arrow:  { order: 5, maxWidth: '6%',  flexBasis: '6%'  },
  };
  /* eslint-enable key-spacing, no-multi-spaces */

  return (
    <a
      key={drive.fullname}
      className="DriveEntry flex flex-col overflow-hidden mb-3 rounded-lg border-t border-white/5 bg-linear-to-b/srgb from-panel to-canvas no-underline"
      ref={el}
      href={`/${drive.dongle_id}/${drive.log_id}`}
      onClick={onClick}
    >
      <div style={!small ? { padding: '18px 32px' } : { padding: 18 }}>
        {drive.demo_title ? (
          <div className="mb-3 w-fit rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-white/80">
            {drive.demo_title}
          </div>
        ) : null}
        <Grid container>
          <div className="grow" style={gridStyle.date}>
            <Typography className="font-semibold">{startDate}</Typography>
            <Typography>{`${startTime} to ${endTime}`}</Typography>
          </div>
          <div className={small ? 'grow text-right' : 'grow'} style={gridStyle.dur}>
            <Typography className="font-semibold">{duration}</Typography>
            <Typography>{distance}</Typography>
          </div>
          <div className="grow" style={gridStyle.origin}>
            <Typography className="font-semibold">{drive.startLocation?.place}</Typography>
            <Typography>{drive.startLocation?.details}</Typography>
          </div>
          <div className={small ? 'grow text-right' : 'grow'} style={gridStyle.dest}>
            <Typography className="font-semibold">{drive.endLocation?.place}</Typography>
            <Typography>{drive.endLocation?.details}</Typography>
          </div>
          {!small && (
            <div className="grow" style={gridStyle.arrow}>
              <RightArrow className="h-full w-8 ml-[25%]" style={{ color: Colors.grey500 }} />
            </div>
          )}
        </Grid>
      </div>
      <Timeline
        route={drive}
        thumbnailsVisible={isVisible}
        zoomOverride={{ start: 0, end: drive.duration }}
      />
    </a>
  );
};

export default connect(() => ({}))(DriveListItem);
