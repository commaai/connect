import { Component } from 'react';
import { connect } from 'react-redux';

class VisibilityHandler extends Component {
  constructor(props) {
    super(props);

    this.prevVisibleCall = 0;
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.handleFocus = this.handleFocus.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
    this.onVisibilityEvent = this.onVisibilityEvent.bind(this);
  }

  componentDidMount() {
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('focus', this.handleFocus);
    document.addEventListener('blur', this.handleBlur);
    this.prevVisibleCall = Date.now() / 1000;

    const { onInit, onVisible } = this.props;
    if (onInit) {
      onVisible();
    }
  }

  componentDidUpdate(prevProps) {
    const { dongleId, onDongleId, onVisible } = this.props;
    if (onDongleId && prevProps.dongleId !== dongleId) {
      this.prevVisibleCall = Date.now() / 1000;
      onVisible();
    }
  }

  componentWillUnmount() {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.removeEventListener('focus', this.handleFocus);
    document.removeEventListener('blur', this.handleBlur);
  }

  handleFocus() {
    this.onVisibilityEvent(true);
  }

  handleBlur() {
    this.onVisibilityEvent(false);
  }

  handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      this.onVisibilityEvent(true);
    } else if (document.visibilityState === 'hidden') {
      this.onVisibilityEvent(false);
    }
  }

  onVisibilityEvent(visible) {
    const { minInterval, onVisible } = this.props;

    const newDate = Date.now() / 1000;
    const dt = newDate - this.prevVisibleCall;
    if (visible && (!minInterval || dt > minInterval)) {
      this.prevVisibleCall = newDate;
      onVisible();
    }
  }

  render() {
    return null;
  }
}

const stateToProps = (state) => ({
  dongleId: state.dongleId,
});

export default connect(stateToProps)(VisibilityHandler);
