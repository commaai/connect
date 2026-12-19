import React, { Component } from 'react';
import { connect } from 'react-redux';
import * as Sentry from '@sentry/react';

import { withStyles, Typography, Menu, MenuItem, CircularProgress, Button, Popper, ListItem, Tooltip } from '@material-ui/core';

import { USERADMIN_URL_ROOT } from '../../api';
import { api } from '../../api/backend';
import { deviceSupportsClips } from '../../api/clips';

import DriveMap from '../DriveMap';
import DriveVideo from '../DriveVideo';
import TimeDisplay from '../TimeDisplay';
import { subscribeWindowSize } from '../../hooks/window';
import UploadQueue from '../Files/UploadQueue';
import ClipMenu from './ClipMenu';
import { askAiPrompt, askAiSegments } from './askAi';
import SwitchLoading from '../utils/SwitchLoading';
import { bufferVideo, seek, play, pause } from '../../timeline/playback';
import Colors from '../../colors';
import { ContentCopy, InfoOutline, OpenInNew, ShareIcon, WarningIcon } from '../../icons';
import { deviceIsOnline, deviceOnCellular, getSegmentNumber } from '../../utils';
import { currentOffset } from '../../timeline';
import { stringifyQuery } from '../../utils/query';
import { analyticsEvent, updateRoute } from '../../actions';
import { fetchEvents } from '../../actions/cached';
import { attachRelTime } from '../../analytics';
import { setRouteViewed, fetchFiles, doUpload, fetchUploadUrls, fetchAthenaQueue, updateFiles, FILE_NAMES } from '../../actions/files';

const publicTooltip = 'Making a route public allows anyone with the route name or link to access it.';
const preservedTooltip = 'Preserving a route will prevent it from being deleted. You can preserve up to 10 routes, or 100 if you have comma prime.';

const styles = () => ({
  mediaOptions: {
    display: 'flex',
    width: 'max-content',
    alignItems: 'center',
    border: '1px solid rgba(255,255,255,.1)',
    borderRadius: 50,
  },
  mediaOption: {
    alignItems: 'center',
    borderRight: '1px solid rgba(255,255,255,.1)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    cursor: 'pointer',
    minHeight: '2em',
    minWidth: '2.75em',
    paddingLeft: '0.9375em',
    paddingRight: '0.9375em',
    '&.disabled': {
      cursor: 'default',
    },
    '&:last-child': {
      borderRight: 'none',
    },
  },
  mediaOptionText: {
    fontSize: '0.75em',
    fontWeight: 500,
    textAlign: 'center',
  },
  mediaOptionsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    '@media (max-width: 600px)': {
      flexWrap: 'nowrap',
      alignItems: 'center',
    },
  },
  viewTabs: {
    '@media (max-width: 600px)': {
      border: 'none',
      borderRadius: 0,
      borderBottom: '1px solid rgba(255,255,255,.1)',
    },
  },
  viewTab: {
    '@media (max-width: 600px)': {
      minHeight: 0,
      minWidth: 0,
      padding: '6px 8px',
      marginBottom: -1,
      borderRight: 'none',
      borderBottom: '2px solid transparent',
    },
    '@media (max-width: 339px)': {
      padding: '6px',
    },
    '&.selected': {
      '@media (max-width: 600px)': {
        borderBottom: '2px solid white',
      },
    },
    '& $mediaOptionText': {
      '@media (max-width: 600px)': {
        fontSize: 13,
      },
    },
  },
  menuOptions: {
    '& $mediaOption': {
      '@media (max-width: 600px)': {
        minHeight: 24,
        minWidth: 0,
        padding: '0 7px',
      },
      '@media (max-width: 339px)': {
        padding: '0 5px',
      },
    },
    '& $mediaOptionText': {
      '@media (max-width: 600px)': {
        fontSize: 11,
        whiteSpace: 'nowrap',
      },
    },
  },
  wideOnly: {
    '@media (max-width: 299px)': {
      display: 'none',
    },
  },
  narrowOnly: {
    display: 'none',
    '@media (max-width: 299px)': {
      display: 'inline',
    },
  },
  menuLoading: {
    position: 'absolute',
    outline: 'none',
    zIndex: 5,
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  },
  filesItem: {
    justifyContent: 'space-between',
    opacity: 1,
  },
  switchListItem: {
    padding: '12px 16px',
    boxSizing: 'content-box',
    height: 24,
    lineHeight: 1,
    '& span': { fontSize: '1rem' },
  },
  offlineMenuItem: {
    height: 'unset',
    flexDirection: 'column',
    alignItems: 'flex-start',
    '& div': {
      display: 'flex',
    },
    '& svg': { marginRight: 8 },
  },
  uploadButton: {
    marginLeft: 12,
    color: Colors.white,
    borderRadius: 13,
    fontSize: '0.8rem',
    padding: '4px 12px',
    minHeight: 19,
    backgroundColor: Colors.white05,
    '&:hover': {
      backgroundColor: Colors.white10,
    },
  },
  fakeUploadButton: {
    marginLeft: 12,
    color: Colors.white,
    fontSize: '0.8rem',
    padding: '4px 12px',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  copySegment: {
    pointerEvents: 'auto',
    opacity: 1,
    '& div': {
      whiteSpace: 'normal',
      padding: '0 6px',
      borderRadius: 4,
      backgroundColor: Colors.white08,
      marginRight: 4,
    },
  },
  shareButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dcameraUploadIcon: {
    fontSize: '1rem',
    marginLeft: 4,
  },
  dcameraUploadInfo: {
    zIndex: 2000,
    textAlign: 'center',
    borderRadius: 14,
    fontSize: '0.8em',
    padding: '6px 8px',
    border: `1px solid ${Colors.white10}`,
    backgroundColor: Colors.grey800,
    color: Colors.white,
    '& p': { fontSize: '0.8rem' },
  },
});

const MediaType = {
  VIDEO: 'video',
  MAP: 'map',
};

class Media extends Component {
  constructor(props) {
    super(props);

    this.state = {
      inView: MediaType.VIDEO,
      windowWidth: window.innerWidth,
      downloadMenu: null,
      clipMenu: null,
      moreInfoMenu: null,
      askAiMenu: null,
      uploadModal: false,
      dcamUploadInfo: null,
      routePreserved: null,
      isMuted: true,
      hasAudio: false,
      clipsSupported: false,
    };

    this.videoContainer = React.createRef();

    this.handleMuteToggle = this.handleMuteToggle.bind(this);
    this.handleFullscreenToggle = this.handleFullscreenToggle.bind(this);
    this.handleAudioStatusChange = this.handleAudioStatusChange.bind(this);
    this.renderMediaOptions = this.renderMediaOptions.bind(this);
    this.renderMenus = this.renderMenus.bind(this);
    this.renderUploadMenuItem = this.renderUploadMenuItem.bind(this);
    this.copySegmentName = this.copySegmentName.bind(this);
    this.openInUseradmin = this.openInUseradmin.bind(this);
    this.shareCurrentRoute = this.shareCurrentRoute.bind(this);
    this.uploadFile = this.uploadFile.bind(this);
    this.uploadFilesAll = this.uploadFilesAll.bind(this);
    this.getUploadStats = this.getUploadStats.bind(this);
    this._uploadStats = this._uploadStats.bind(this);
    this.downloadFile = this.downloadFile.bind(this);
    this.onPublicToggle = this.onPublicToggle.bind(this);
    this.fetchRoutePreserved = this.fetchRoutePreserved.bind(this);
    this.onPreserveToggle = this.onPreserveToggle.bind(this);

    this.routeViewed = false;
  }

  handleMuteToggle() {
    this.setState(prevState => ({ isMuted: !prevState.isMuted }));
  }

  handleAudioStatusChange(hasAudio) {
    this.setState({ hasAudio });
  }

  handleFullscreenToggle() {
    const video = this.videoContainer.current.querySelector('video');
    if (!video) return;
    const onExit = () => {
      if (document.fullscreenElement) return;
      video.removeEventListener('fullscreenchange', onExit);
      video.controls = false;
      this.props.dispatch(seek(video.currentTime * 1000 + (this.props.currentRoute.videoStartOffset || 0)));
      this.props.dispatch(video.paused ? pause() : play());
    };
    if (document.fullscreenEnabled) {
      video.controls = true;
      video.addEventListener('fullscreenchange', onExit);
      video.requestFullscreen();
    } else {
      video.addEventListener('webkitendfullscreen', onExit, { once: true });
      video.webkitEnterFullscreen();
    }
  }

  componentDidMount() {
    this.mounted = true;
    this.unsubscribeWindowSize = subscribeWindowSize(({ width }) => {
      this.setState({ windowWidth: width });
    });
    this.componentDidUpdate({}, {});
  }

  componentDidUpdate(prevProps, prevState) {
    const { windowWidth, inView, downloadMenu, moreInfoMenu, askAiMenu, routePreserved } = this.state;
    const showMapAlways = windowWidth >= 1536;
    if (prevProps.dongleId !== this.props.dongleId) {
      this.setState({ clipsSupported: false, clipMenu: null });
      this.checkClipsSupport();
    } else if (!deviceIsOnline(prevProps.device) && deviceIsOnline(this.props.device)) {
      this.checkClipsSupport();
    }
    if (showMapAlways && inView === MediaType.MAP) {
      this.setState({ inView: MediaType.VIDEO });
    }

    if (!showMapAlways && inView === MediaType.MAP && this.props.isBufferingVideo) {
      this.props.dispatch(bufferVideo(false));
    }

    if (prevProps.currentRoute !== this.props.currentRoute && this.props.currentRoute) {
      this.props.dispatch(fetchEvents(this.props.currentRoute));
    }

    if (prevState.inView && prevState.inView !== this.state.inView) {
      this.props.dispatch(analyticsEvent('media_switch_view', { in_view: this.state.inView }));
    }

    if (this.props.currentRoute && ((!prevState.downloadMenu && downloadMenu)
      || (!this.props.files && !prevState.moreInfoMenu && moreInfoMenu)
      || (!prevProps.currentRoute && (downloadMenu || moreInfoMenu)))) {
      if ((this.props.device && !this.props.device.shared) || this.props.profile?.superuser) {
        this.props.dispatch(fetchAthenaQueue(this.props.dongleId));
      }
      this.props.dispatch(fetchFiles(this.props.currentRoute.fullname));
    }

    if (this.props.currentRoute && !prevState.askAiMenu && askAiMenu) {
      // fresh signed log urls, they expire after an hour
      this.props.dispatch(fetchFiles(this.props.currentRoute.fullname, true));
    }

    if (routePreserved === null && (this.props.device?.is_owner || this.props.profile?.superuser)
      && (!prevState.moreInfoMenu && !prevProps.currentRoute) !== (moreInfoMenu && this.props.currentRoute)) {
      this.fetchRoutePreserved();
    }

    if (!this.routeViewed && this.props.currentRoute && ((this.props.device && !this.props.device.shared) || this.props.profile?.superuser)) {
      this.props.dispatch(setRouteViewed(this.props.dongleId, this.props.currentRoute.fullname));
      this.routeViewed = true;
    }
  }

  componentWillUnmount() {
    this.mounted = false;
    this.unsubscribeWindowSize?.();
  }

  async checkClipsSupport() {
    const { device, dongleId } = this.props;
    try {
      const clipsSupported = await deviceSupportsClips(device);
      if (this.mounted && dongleId === this.props.dongleId) this.setState({ clipsSupported });
    } catch (error) {
      // The button stays hidden when Athena is unavailable or too old.
    }
  }

  async copySegmentName() {
    const { currentRoute } = this.props;
    if (!currentRoute || !navigator.clipboard) {
      return;
    }

    await navigator.clipboard.writeText(`${currentRoute.fullname.replace('|', '/')}/${getSegmentNumber(currentRoute)}`);
    this.setState({ moreInfoMenu: null });
  }

  openInUseradmin() {
    const { currentRoute } = this.props;
    if (!currentRoute) {
      return;
    }

    const event_parameters = {
      route_start_time: currentRoute.start_time_utc_millis,
    };
    attachRelTime(event_parameters, 'route_start_time', true, 'h');
    this.props.dispatch(analyticsEvent('open_in_useradmin', event_parameters));

    const params = { onebox: currentRoute.fullname };
    const win = window.open(`${USERADMIN_URL_ROOT}?${stringifyQuery(params)}`, '_blank');
    if (win.focus) {
      win.focus();
    }
  }

  async shareCurrentRoute() {
    try {
      await navigator.share({
        title: 'comma connect',
        url: window.location.href,
      });
    } catch (err) {
      console.error(err);
      Sentry.captureException(err, { fingerprint: 'media_navigator_share' });
    }
  }

  async uploadFile(type) {
    const { dongleId, currentRoute } = this.props;
    if (!currentRoute) {
      return;
    }

    this.props.dispatch(analyticsEvent('files_upload', {
      type,
    }));

    const routeNoDongleId = currentRoute.fullname.split('|')[1];
    const fileName = `${dongleId}|${routeNoDongleId}--${getSegmentNumber(currentRoute)}/${type}`;

    const uploading = {};
    uploading[fileName] = { requested: true };
    this.props.dispatch(updateFiles(uploading));

    let paths = [];
    let url_promises = [];

    // request all possible file names
    for (const fn of FILE_NAMES[type]) {
      const path = `${routeNoDongleId}--${getSegmentNumber(currentRoute)}/${fn}`;
      paths.push(path);
      url_promises.push(fetchUploadUrls(dongleId, [path]).then(urls => urls[0]));
    }

    const urls = await Promise.all(url_promises);
    if (urls) {
      this.props.dispatch(doUpload(dongleId, paths, urls));
    }
  }

  async uploadFilesAll(types) {
    const { dongleId, currentRoute, loop, files } = this.props;
    if (types === undefined) {
      types = ['logs', 'cameras', 'dcameras', 'ecameras'];
    }

    if (!currentRoute || !files) {
      return;
    }

    this.props.dispatch(analyticsEvent('files_upload_all', {
      types: types.length === 1 && types[0] === 'logs' ? 'logs' : 'all',
    }));

    const uploading = {};
    const adjusted_start_time = currentRoute.start_time_utc_millis + loop.startTime;
    for (let i = 0; i < currentRoute.segment_numbers.length; i++) {
      if (currentRoute.segment_start_times[i] < adjusted_start_time + loop.duration
        && currentRoute.segment_end_times[i] > adjusted_start_time) {
        types.forEach((type) => {
          const fileName = `${currentRoute.fullname}--${currentRoute.segment_numbers[i]}/${type}`;
          if (!files[fileName]) {
            uploading[fileName] = { requested: true };
          }
        });
      }
    }
    this.props.dispatch(updateFiles(uploading));

    const paths = Object.keys(uploading).flatMap((fileName) => {
      const [seg, type] = fileName.split('/');
      return FILE_NAMES[type].map(file => `${seg.split('|')[1]}/${file}`);
    });

    const urls = await fetchUploadUrls(dongleId, paths);
    if (urls) {
      this.props.dispatch(doUpload(dongleId, paths, urls));
    }
  }

  _uploadStats(types, count, uploaded, uploading, paused, requested) {
    const { currentRoute, loop, files } = this.props;
    const adjusted_start_time = currentRoute.start_time_utc_millis + loop.startTime;

    for (let i = 0; i < currentRoute.segment_numbers.length; i++) {
      if (currentRoute.segment_start_times[i] < adjusted_start_time + loop.duration
        && currentRoute.segment_end_times[i] > adjusted_start_time) {
        for (let j = 0; j < types.length; j++) {
          count += 1;
          const log = files[`${currentRoute.fullname}--${currentRoute.segment_numbers[i]}/${types[j]}`];
          if (log) {
            uploaded += Boolean(log.url || log.notFound);
            uploading += Boolean(log.progress !== undefined);
            paused += Boolean(log.paused);
            requested += Boolean(log.requested);
          }
        }
      }
    }

    return [count, uploaded, uploading, paused, requested];
  }

  getUploadStats() {
    const { currentRoute, files } = this.props;
    if (!files || !currentRoute) {
      return null;
    }
    const [countRlog, uploadedRlog, uploadingRlog, pausedRlog, requestedRlog] = this._uploadStats(['logs'], 0, 0, 0, 0, 0);

    const camTypes = ['cameras', 'dcameras', 'ecameras'];
    const [countAll, uploadedAll, uploadingAll, pausedAll, requestedAll] = this._uploadStats(camTypes, countRlog, uploadedRlog, uploadingRlog, pausedRlog, requestedRlog);

    return {
      canRequestAll: countAll - uploadedAll - uploadingAll - requestedAll,
      canRequestRlog: countRlog - uploadedRlog - uploadingRlog - requestedRlog,
      isUploadingAll: !(countAll - uploadedAll - uploadingAll),
      isUploadingRlog: !(countRlog - uploadedRlog - uploadingRlog),
      isUploadedAll: !(countAll - uploadedAll),
      isUploadedRlog: !(countRlog - uploadedRlog),
      isPausedAll: Boolean(pausedAll > 0 && pausedAll === uploadingAll),
    };
  }

  downloadFile(file, type) {
    const { currentRoute } = this.props;

    const eventParameters = {
      type,
      route_start_time: currentRoute.start_time_utc_millis,
    };
    attachRelTime(eventParameters, 'route_start_time', true, 'h');
    this.props.dispatch(analyticsEvent('download_file', eventParameters));

    window.location.href = file.url;
  }

  async onPublicToggle(ev) {
    const isPublic = ev.target.checked;
    try {
      const resp = await api.routes.setRoutePublic(this.props.currentRoute.fullname, isPublic);
      if (resp && resp.fullname === this.props.currentRoute.fullname) {
        this.props.dispatch(updateRoute(this.props.currentRoute.fullname, { is_public: resp.is_public }));
        if (resp.is_public !== isPublic) {
          return { error: 'unable to update' };
        }
      }
      return null;
    } catch (err) {
      console.error(err);
      Sentry.captureException(err, { fingerprint: 'media_toggle_public' });
      return { error: 'could not update' };
    }
  }

  async fetchRoutePreserved() {
    try {
      const resp = await api.routes.getPreservedRoutes(this.props.dongleId);
      if (resp && Array.isArray(resp) && this.props.currentRoute) {
        if (resp.find((r) => r.fullname === this.props.currentRoute.fullname)) {
          this.setState({ routePreserved: true });
          return;
        }
        this.setState({ routePreserved: false });
      }
    } catch (err) {
      console.error(err);
      Sentry.captureException(err, { fingerprint: 'media_fetch_preserved' });
    }
  }

  async onPreserveToggle(ev) {
    const preserved = ev.target.checked;
    try {
      const resp = await api.routes.setRoutePreserved(this.props.currentRoute.fullname, preserved);
      if (resp && resp.success) {
        this.setState({ routePreserved: preserved });
        return null;
      }
      this.fetchRoutePreserved();
      return { error: 'unable to update' };
    } catch (err) {
      console.error(err);
      Sentry.captureException(err, { fingerprint: 'media_toggle_preserved' });
      this.fetchRoutePreserved();
      return { error: 'could not update' };
    }
  }

  render() {
    const { inView, windowWidth, isMuted, hasAudio } = this.state;

    if (this.props.menusOnly) { // for test
      return this.renderMenus(true);
    }

    const showMapAlways = windowWidth >= 1536;

    return (
      <div className="flex flex-col gap-4">
        {this.renderMediaOptions(showMapAlways)}
        <div className="flex flex-row gap-5">
          <div ref={this.videoContainer} className={showMapAlways ? 'w-[60%]' : 'w-full'}>
            {inView === MediaType.VIDEO && (
              <DriveVideo
                isMuted={isMuted}
                onAudioStatusChange={this.handleAudioStatusChange}
              />
            )}
            {(inView === MediaType.MAP && !showMapAlways) && (
              <div className="w-full">
                <DriveMap />
              </div>
            )}
          </div>
          {(inView === MediaType.VIDEO && showMapAlways) &&
            <div className="w-[40%]">
              <DriveMap />
            </div>
          }
        </div>
        <div className={`${showMapAlways ? 'w-[60%]' : 'w-full'} self-start flex justify-center`}>
          <TimeDisplay
            isThin
            isMuted={isMuted}
            hasAudio={hasAudio}
            onMuteToggle={this.handleMuteToggle}
            onFullscreenToggle={this.handleFullscreenToggle}
          />
        </div>
      </div>
    );
  }

  renderMediaOptions(showMapAlways) {
    const { classes, device } = this.props;
    const { inView, clipsSupported } = this.state;
    return (
      <>
        <div className={classes.mediaOptionsRow}>
          { !showMapAlways && (
            <div className={`${classes.mediaOptions} ${classes.viewTabs}`}>
              <div
                className={`${classes.mediaOption} ${classes.viewTab} ${inView === MediaType.VIDEO ? 'selected' : ''}`}
                style={inView !== MediaType.VIDEO ? { opacity: 0.6 } : {}}
                onClick={() => this.setState({ inView: MediaType.VIDEO })}
              >
                <Typography className={classes.mediaOptionText}>Video</Typography>
              </div>
              <div
                className={`${classes.mediaOption} ${classes.viewTab} ${inView === MediaType.MAP ? 'selected' : ''}`}
                style={inView !== MediaType.MAP ? { opacity: 0.6 } : { }}
                onClick={() => this.setState({ inView: MediaType.MAP })}
              >
                <Typography className={classes.mediaOptionText}>Map</Typography>
              </div>
            </div>
          )}
          <div className={`${classes.mediaOptions} ${classes.menuOptions} ml-auto`}>
            {clipsSupported && <Tooltip title={deviceIsOnline(device) ? '' : 'Device offline'} placement="top">
              <div
                className={classes.mediaOption}
                style={deviceIsOnline(device) ? {} : { opacity: 0.7 }}
                aria-haspopup="true"
                onClick={(ev) => deviceIsOnline(device) && this.setState({ clipMenu: ev.currentTarget })}
              >
                <Typography className={classes.mediaOptionText}>Clip</Typography>
              </div>
            </Tooltip>}
            <div
              className={classes.mediaOption}
              aria-haspopup="true"
              onClick={ (ev) => this.setState({ askAiMenu: ev.target, askAiOffset: currentOffset() }) }
            >
              <Typography className={classes.mediaOptionText}>Ask AI</Typography>
            </div>
            <div
              className={classes.mediaOption}
              aria-haspopup="true"
              onClick={ (ev) => this.setState({ downloadMenu: ev.target }) }
            >
              <Typography className={classes.mediaOptionText}>Files</Typography>
            </div>
            <div
              className={classes.mediaOption}
              aria-haspopup="true"
              onClick={ (ev) => this.setState({ moreInfoMenu: ev.target }) }
            >
              <Typography className={classes.mediaOptionText}><span className={classes.wideOnly}>More info</span><span className={classes.narrowOnly}>More</span></Typography>
            </div>
          </div>
        </div>
        { this.renderMenus() }
      </>
    );
  }

  renderMenus(alwaysOpen = false) {
    const { currentRoute, device, classes, files, profile } = this.props;
    const { downloadMenu, clipMenu, moreInfoMenu, askAiMenu, askAiOffset, uploadModal, windowWidth, dcamUploadInfo, routePreserved } = this.state;

    if (!device) {
      return null;
    }

    let fcam = {}; let ecam = {}; let dcam = {}; let
      rlog = {};
    if (files && currentRoute) {
      const seg = `${currentRoute.fullname}--${getSegmentNumber(currentRoute)}`;
      fcam = files[`${seg}/cameras`] || {};
      ecam = files[`${seg}/ecameras`] || {};
      dcam = files[`${seg}/dcameras`] || {};
      rlog = files[`${seg}/logs`] || {};
    }

    const canUpload = device.is_owner || (profile && profile.superuser);
    const uploadButtonWidth = windowWidth < 425 ? 80 : 120;
    const buttons = [
      [fcam, 'Road camera', 'cameras'],
      [ecam, 'Wide road camera', 'ecameras'],
      [dcam, 'Driver camera', 'dcameras'],
      [rlog, 'Log data', 'logs'],
    ];

    const stats = this.getUploadStats();
    const rlogUploadDisabled = !stats || stats.isUploadedRlog || stats.isUploadingRlog || !stats.canRequestRlog;
    const allUploadDisabled = !stats || stats.isUploadedAll || stats.isUploadingAll || !stats.canRequestAll;

    return (
      <>
        <ClipMenu
          open={Boolean(alwaysOpen || clipMenu)}
          dongleId={this.props.dongleId}
          anchorEl={clipMenu}
          onClose={() => this.setState({ clipMenu: null })}
          route={currentRoute}
          routes={this.props.routes}
          zoom={this.props.zoom}
          deviceOnline={deviceIsOnline(device)}
        />
        <Menu
          id="menu-download"
          open={ Boolean(alwaysOpen || downloadMenu) }
          anchorEl={ downloadMenu }
          onClose={ () => this.setState({ downloadMenu: null }) }
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          { !files
          && (
          <div className={ classes.menuLoading }>
            <CircularProgress size={ 36 } style={{ color: Colors.white }} />
          </div>
          )}
          { buttons.filter((b) => Boolean(b)).map(this.renderUploadMenuItem)}
          <hr />
          <MenuItem
            className={ classes.filesItem }
            disabled
            style={ files && stats ? { pointerEvents: 'auto' } : { color: Colors.white60 } }
          >
            All logs
            { Boolean(files && canUpload && !rlogUploadDisabled)
            && (
            <Button
              className={ classes.uploadButton }
              style={{ minWidth: uploadButtonWidth }}
              onClick={ () => this.uploadFilesAll(['logs']) }
            >
              {`upload ${stats.canRequestRlog} logs`}
            </Button>
            )}
            { Boolean(canUpload && rlogUploadDisabled && stats)
            && (
            <div className={ classes.fakeUploadButton } style={{ minWidth: (uploadButtonWidth - 24) }}>
              { stats.isUploadedRlog
                ? 'uploaded'
                : (stats.isUploadingRlog ? 'pending' : <CircularProgress style={{ color: Colors.white }} size={ 17 } />)}
            </div>
            )}
          </MenuItem>
          <MenuItem
            className={ classes.filesItem }
            disabled
            style={ files && stats ? { pointerEvents: 'auto' } : { color: Colors.white60 } }
          >
            All files
            { Boolean(files && canUpload && !allUploadDisabled)
            && (
            <Button
              className={ classes.uploadButton }
              style={{ minWidth: uploadButtonWidth }}
              onClick={ () => this.uploadFilesAll() }
            >
              {`upload ${stats.canRequestAll} files`}
            </Button>
            )}
            { Boolean(canUpload && allUploadDisabled && stats)
            && (
            <div className={ classes.fakeUploadButton } style={{ minWidth: (uploadButtonWidth - 24) }}>
              { stats.isUploadedAll
                ? 'uploaded'
                : (stats.isUploadingAll ? 'pending' : <CircularProgress style={{ color: Colors.white }} size={ 17 } />)}
            </div>
            )}
          </MenuItem>
          <hr />
          { deviceIsOnline(device) || !files ? (
            <MenuItem
              onClick={ files ? () => this.setState({ uploadModal: true, downloadMenu: null }) : null }
              style={ files ? { pointerEvents: 'auto' } : { color: Colors.white60 } }
              className={ classes.filesItem }
              disabled={ !files }
            >
              View upload queue
            </MenuItem>
          )
            : (
              <MenuItem className={ classes.offlineMenuItem } disabled>
                <div>
                  <WarningIcon />
                  Device offline
                </div>
                <span style={{ fontSize: '0.8rem' }}>uploading will resume when device is online</span>
              </MenuItem>
            )}
          { stats && stats.isPausedAll && deviceOnCellular(device)
          && (
          <MenuItem className={ classes.offlineMenuItem } disabled>
            <div>
              <WarningIcon />
              Connect to WiFi
            </div>
            <span style={{ fontSize: '0.8rem' }}>uploading paused on cellular connection</span>
          </MenuItem>
          )}
        </Menu>
        <Menu
          id="menu-info"
          open={ Boolean(alwaysOpen || moreInfoMenu) }
          anchorEl={ moreInfoMenu }
          onClose={ () => this.setState({ moreInfoMenu: null }) }
          transformOrigin={{ vertical: 'top', horizontal: windowWidth > 400 ? 260 : 300 }}
        >
          <MenuItem
            className={ classes.copySegment }
            onClick={ this.copySegmentName }
            style={{ fontSize: windowWidth > 400 ? '0.8rem' : '0.7rem' }}
          >
            <div>{ currentRoute ? `${currentRoute.fullname.replace('|', '/')}/${getSegmentNumber(currentRoute)}` : '---' }</div>
            <ContentCopy />
          </MenuItem>
          { typeof navigator.share !== 'undefined'
          && (
          <MenuItem onClick={ this.shareCurrentRoute } className={ classes.shareButton }>
            Share this route
            <ShareIcon />
          </MenuItem>
          )}
          <hr />
          <MenuItem onClick={ this.openInUseradmin }>
            View in useradmin
          </MenuItem>
          { Boolean(device?.is_owner || (profile && profile.superuser)) && [
            <hr key="1" />,
            <ListItem key="2" className={ classes.switchListItem }>
              <SwitchLoading
                checked={ currentRoute?.is_public }
                onChange={ this.onPublicToggle }
                label="Public access"
                tooltip={publicTooltip}
              />
            </ListItem>,
            <ListItem key="3" className={ classes.switchListItem }>
              <SwitchLoading
                checked={ Boolean(routePreserved) }
                loading={ routePreserved === null }
                onChange={ this.onPreserveToggle }
                label="Preserved"
                tooltip={preservedTooltip}
              />
            </ListItem>,
          ] }
        </Menu>
        <Menu
          id="menu-ask-ai"
          open={ Boolean(alwaysOpen || askAiMenu) }
          anchorEl={ askAiMenu }
          onClose={ () => this.setState({ askAiMenu: null }) }
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          { this.renderAskAiItems(askAiOffset) }
        </Menu>
        <UploadQueue
          open={ uploadModal }
          onClose={ () => this.setState({ uploadModal: false }) }
          update={ Boolean(moreInfoMenu || uploadModal || downloadMenu) }
          store={ this.props.store }
          device={ device }
        />
        <Popper
          open={ Boolean(dcamUploadInfo) }
          placement="bottom"
          anchorEl={ dcamUploadInfo }
          className={ classes.dcameraUploadInfo }
        >
          <Typography>make sure to enable the &ldquo;Record and Upload Driver Camera&rdquo; toggle</Typography>
        </Popper>
      </>
    );
  }

  renderAskAiItems(offset) {
    const { currentRoute, files, loop } = this.props;
    if (!currentRoute || !files) {
      return <MenuItem disabled>Loading logs...</MenuItem>;
    }

    const prompt = askAiPrompt(currentRoute, files, askAiSegments(loop, offset || 0), offset || 0);
    const q = encodeURIComponent(prompt);
    const onClick = (app) => () => {
      this.props.dispatch(analyticsEvent('ask_ai', { app }));
      this.setState({ askAiMenu: null });
    };
    return [
      <MenuItem className="gap-2" key="chatgpt" component="a" href={ `https://chatgpt.com/?q=${q}` } target="_blank" rel="noopener" onClick={ onClick('chatgpt') }>
        Ask ChatGPT
        <OpenInNew aria-hidden="true" className="ml-auto !h-4 !w-4" />
      </MenuItem>,
      <MenuItem className="gap-2" key="claude" component="a" href={ `https://claude.ai/new?q=${q}` } target="_blank" rel="noopener" onClick={ onClick('claude') }>
        Ask Claude
        <OpenInNew aria-hidden="true" className="ml-auto !h-4 !w-4" />
      </MenuItem>,
      typeof navigator.share !== 'undefined' && (
        <MenuItem key="share" onClick={ () => { onClick('share')(); navigator.share({ text: prompt }).catch(() => {}); } }>
          Share to app...
        </MenuItem>
      ),
      <MenuItem className="gap-2" key="copy" onClick={ () => { onClick('copy')(); navigator.clipboard?.writeText(prompt); } }>
        Copy prompt
        <ContentCopy aria-hidden="true" className="ml-auto !h-4 !w-4" />
      </MenuItem>,
    ];
  }

  renderUploadMenuItem([file, name, type]) {
    const { device, classes, files, profile } = this.props;
    const { windowWidth } = this.state;

    const canUpload = device.is_owner || (profile && profile.superuser);
    const uploadButtonWidth = windowWidth < 425 ? 80 : 120;

    let button;
    if (!files) {
      button = null;
    } else if (file.url) {
      button = (
        <Button
          className={ classes.uploadButton }
          style={{ minWidth: uploadButtonWidth }}
          onClick={ () => this.downloadFile(file, type) }
        >
          download
        </Button>
      );
    } else if (file.progress !== undefined) {
      button = (
        <div className={ classes.fakeUploadButton } style={{ minWidth: (uploadButtonWidth - 24) }}>
          { file.current
            ? `${Math.floor(file.progress * 100)}%`
            : (file.paused ? 'paused' : 'pending') }
        </div>
      );
    } else if (file.requested) {
      button = (
        <div className={ classes.fakeUploadButton } style={{ minWidth: (uploadButtonWidth - 24) }}>
          <CircularProgress style={{ color: Colors.white }} size={ 17 } />
        </div>
      );
    } else if (file.notFound) {
      button = (
        <div
          className={ classes.fakeUploadButton }
          style={{ minWidth: (uploadButtonWidth - 24) }}
          onMouseEnter={ type === 'dcameras' ? (ev) => this.setState({ dcamUploadInfo: ev.target }) : null }
          onMouseLeave={ type === 'dcameras' ? () => this.setState({ dcamUploadInfo: null }) : null }
        >
          not found
          { type === 'dcameras' && <InfoOutline className={ classes.dcameraUploadIcon } /> }
        </div>
      );
    } else if (!canUpload) {
      button = (
        <Button className={ classes.uploadButton } style={{ minWidth: uploadButtonWidth }} disabled>
          download
        </Button>
      );
    } else {
      button = (
        <Button
          className={ classes.uploadButton }
          style={{ minWidth: uploadButtonWidth }}
          onClick={ () => this.uploadFile(type) }
        >
          { windowWidth < 425 ? 'upload' : 'request upload' }
        </Button>
      );
    }

    return (
      <MenuItem
        key={ type }
        disabled
        className={ classes.filesItem }
        style={ files ? { pointerEvents: 'auto' } : { color: Colors.white60 } }
      >
        { name }
        { button }
      </MenuItem>
    );
  }
}

const stateToProps = (state) => ({
  dongleId: state.dongleId,
  device: state.device,
  routes: state.routes,
  currentRoute: state.currentRoute,
  zoom: state.zoom,
  loop: state.loop,
  filter: state.filter,
  files: state.files,
  profile: state.profile,
  isBufferingVideo: state.isBufferingVideo,
});

export default connect(stateToProps)(withStyles(styles)(Media));
