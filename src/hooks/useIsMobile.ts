import { Grid } from 'antd';

// False until the breakpoints are known, so desktop is the default layout
const useIsMobile = () => Grid.useBreakpoint().md === false;

export default useIsMobile;
